import { ObjectId } from 'mongodb';

export function toObjectId(value: ObjectId | string): ObjectId {
  if (value instanceof ObjectId) return value;
  if (typeof value === 'string' && ObjectId.isValid(value)) {
    return new ObjectId(value);
  }
  throw new Error(`Invalid ObjectId value: ${String(value)}`);
}
