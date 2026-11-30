import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PlainTextTranslationDocument = PlainTextTranslation & Document;

@Schema({ timestamps: true, collection: 'plain_text_translations' })
export class PlainTextTranslation {
  @Prop({ required: true, trim: true, maxlength: 64, index: true })
  contentHash: string;

  @Prop({ required: true, trim: true, maxlength: 16, index: true })
  locale: string;

  @Prop({ required: true, trim: true, maxlength: 4000 })
  text: string;

  @Prop({ default: '', trim: true, maxlength: 64 })
  model: string;
}

export const PlainTextTranslationSchema = SchemaFactory.createForClass(PlainTextTranslation);

PlainTextTranslationSchema.index({ contentHash: 1, locale: 1 }, { unique: true });
