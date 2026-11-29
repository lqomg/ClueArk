import { Types } from 'mongoose';
import { resolveRefIdString, resolveRefObjectId } from './mongoose.utils';

describe('resolveRefIdString', () => {
  it('returns string id for ObjectId', () => {
    const oid = new Types.ObjectId();
    expect(resolveRefIdString(oid)).toBe(String(oid));
  });

  it('returns _id for populated ref', () => {
    const oid = new Types.ObjectId();
    expect(resolveRefIdString({ _id: oid, displayName: 'x' } as { _id: Types.ObjectId })).toBe(
      String(oid),
    );
  });

  it('returns fallback for null', () => {
    expect(resolveRefIdString(null, 'fb')).toBe('fb');
  });

  it('does not stringify populated doc as [object Object]', () => {
    const oid = new Types.ObjectId();
    expect(String({ _id: oid })).toBe('[object Object]');
    expect(resolveRefIdString({ _id: oid })).toBe(String(oid));
  });
});

describe('resolveRefObjectId', () => {
  it('returns ObjectId from populated ref', () => {
    const oid = new Types.ObjectId();
    expect(resolveRefObjectId({ _id: oid }).equals(oid)).toBe(true);
  });

  it('uses fallback when ref is missing', () => {
    const fallback = new Types.ObjectId().toHexString();
    expect(resolveRefObjectId(null, fallback).toHexString()).toBe(fallback);
  });
});
