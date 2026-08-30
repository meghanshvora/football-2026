import { ObjectId } from 'mongodb';

export function toObjectId(value: ObjectId | string): ObjectId {
  if (value instanceof ObjectId) return value;
  if (typeof value === 'string' && ObjectId.isValid(value)) {
    return new ObjectId(value);
  }
  throw new Error(`Invalid ObjectId value: ${String(value)}`);
}

export function isObjectIdValue(value: unknown): value is ObjectId {
  return value instanceof ObjectId;
}

export function isObjectIdString(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
}
