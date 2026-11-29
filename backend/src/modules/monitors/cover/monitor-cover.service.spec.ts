import { MonitorCoverService } from './monitor-cover.service';

describe('MonitorCoverService', () => {
  it('returns null when object storage is disabled', async () => {
    const service = new MonitorCoverService(
      { updateOne: jest.fn() } as never,
      { isEnabled: () => false, put: jest.fn(), publicUrl: jest.fn() } as never,
      { createLogger: () => ({ debug: jest.fn(), warn: jest.fn(), error: jest.fn() }) } as never,
    );
    await expect(
      service.generateAndPersist('507f1f77bcf86cd799439011', '测试专题', ['主体']),
    ).resolves.toBeNull();
  });

  it('uploads png and persists coverImageUrl', async () => {
    const updateOne = jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) });
    const put = jest.fn().mockResolvedValue(undefined);
    const publicUrl = jest.fn().mockReturnValue('https://cdn.example/monitor-covers/abc.png');
    const service = new MonitorCoverService(
      { updateOne } as never,
      { isEnabled: () => true, put, publicUrl } as never,
      { createLogger: () => ({ debug: jest.fn(), warn: jest.fn(), error: jest.fn() }) } as never,
    );

    const render = jest
      .spyOn(service, 'renderPng')
      .mockResolvedValue(Buffer.from('fake-png'));

    const url = await service.generateAndPersist('507f1f77bcf86cd799439011', '测试专题', [
      '主体',
      'Alpha',
    ]);
    expect(url).toBe('https://cdn.example/monitor-covers/abc.png');
    expect(render).toHaveBeenCalledWith('507f1f77bcf86cd799439011', '测试专题', [
      '主体',
      'Alpha',
    ]);
    expect(put).toHaveBeenCalledWith(
      expect.stringMatching(/^monitor-covers\/[a-f0-9]{32}\.png$/),
      expect.any(Buffer),
      'image/png',
    );
    expect(updateOne).toHaveBeenCalled();
  });

  it('uploadCoverBuffer rejects when storage disabled', async () => {
    const service = new MonitorCoverService(
      { updateOne: jest.fn() } as never,
      { isEnabled: () => false, put: jest.fn(), publicUrl: jest.fn() } as never,
      { createLogger: () => ({ debug: jest.fn(), warn: jest.fn(), error: jest.fn() }) } as never,
    );
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]);
    await expect(service.uploadCoverBuffer(png)).rejects.toThrow('object_storage_unavailable');
  });

  it('uploadCoverBuffer uploads sniffed image', async () => {
    const put = jest.fn().mockResolvedValue(undefined);
    const publicUrl = jest.fn().mockReturnValue('https://cdn.example/monitor-covers/x.png');
    const service = new MonitorCoverService(
      { updateOne: jest.fn() } as never,
      { isEnabled: () => true, put, publicUrl } as never,
      { createLogger: () => ({ debug: jest.fn(), warn: jest.fn(), error: jest.fn() }) } as never,
    );
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]);
    const result = await service.uploadCoverBuffer(png);
    expect(result.coverImageUrl).toBe('https://cdn.example/monitor-covers/x.png');
    expect(result.coverKey).toMatch(/^monitor-covers\/[a-f0-9]{32}\.png$/);
    expect(put).toHaveBeenCalledWith(result.coverKey, png, 'image/png');
  });
});
