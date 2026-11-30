import { Body, Controller, Delete, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators';
import { HengSessionService } from './heng-session.service';
import { MonitorsService } from '../monitors/monitors.service';

class HengMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  text!: string;
}

class CreateHengSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  monitorId?: string;
}

@Controller('heng')
@UseGuards(JwtAuthGuard)
export class HengController {
  constructor(
    private readonly sessions: HengSessionService,
    private readonly monitors: MonitorsService,
  ) {}

  @Post('sessions')
  createSession(
    @CurrentUser('userId') userId: string,
    @Body() dto: CreateHengSessionDto = {},
  ) {
    return this.sessions.create(userId, { monitorId: dto?.monitorId });
  }

  @Get('sessions')
  listSessions(@CurrentUser('userId') userId: string) {
    return this.sessions.list(userId);
  }

  @Get('sessions/:id')
  getSession(@CurrentUser('userId') userId: string, @Param('id') id: string) {
    return this.sessions.get(userId, id);
  }

  @Delete('sessions/:id')
  deleteSession(@CurrentUser('userId') userId: string, @Param('id') id: string) {
    return this.sessions.softDelete(userId, id);
  }

  @Post('sessions/:id/messages')
  async message(
    @CurrentUser('userId') userId: string,
    @Param('id') id: string,
    @Body() dto: HengMessageDto,
    @Res() res: Response,
  ) {
    const iterator = this.sessions.messageStream(userId, id, dto.text)[Symbol.asyncIterator]();
    const stepStart = await iterator.next();
    let step = stepStart;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let closed = false;
    res.on('close', () => {
      closed = true;
    });
    const write = (event: unknown) => {
      if (!closed) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    // Idle heartbeat: reduce proxy idle SSE disconnects
    const heartbeat = setInterval(() => {
      write({ type: 'ping', ts: Date.now() });
    }, 15_000);

    try {
      while (!step.done) {
        write(step.value);
        step = await iterator.next();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'heng_agent_failed';
      write({ type: 'error', message: message.slice(0, 300) });
    } finally {
      clearInterval(heartbeat);
    }
    if (!closed) res.end();
  }
}
