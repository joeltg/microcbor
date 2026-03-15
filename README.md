# microcbor

[![standard-readme compliant](https://img.shields.io/badge/readme%20style-standard-brightgreen.svg)](https://github.com/RichardLitt/standard-readme) [![license](https://img.shields.io/github/license/joeltg/microcbor)](https://opensource.org/licenses/MIT) [![NPM version](https://img.shields.io/npm/v/microcbor)](https://www.npmjs.com/package/microcbor) ![TypeScript types](https://img.shields.io/npm/types/microcbor)

Encode JavaScript values as canonical CBOR.

microcbor is a minimal JavaScript [CBOR](https://cbor.io/) implementation featuring

- small footprint
- fast performance
- `Iterable` and `AsyncIterable` streaming APIs with "chunk recycling" encoding option
- [Web Streams API](https://developer.mozilla.org/en-US/docs/Web/API/Streams_API)-compatible [TransformStream](https://developer.mozilla.org/en-US/docs/Web/API/TransformStream) classes with proper backpressure
- key mapping and value validation with `onKey()`, `onValue()` callbacks.

microcbor follows the [deterministic CBOR encoding requirements](https://www.rfc-editor.org/rfc/rfc8949.html#core-det) - all floating-point numbers are serialized in the smallest possible size without losing precision, and object entries are always sorted by key in byte-wise utf-8 lexicographic order. `NaN` is always serialized as `0xf97e00`. **microcbor doesn't support tags, bigints, typed arrays, non-string keys, or indefinite-length collections.**

This library is TypeScript-native, ESM-only, and has just **one dependency** [joeltg/fp16](https://github.com/joeltg/fp16) for half-precision floats.

## Table of Contents

- [Install](#install)
- [Usage](#usage)
- [API](#api)
  - [CBOR Values](#cbor-values)
  - [Encoding](#encoding)
    - [`EncodeOptions`](#encodeoptions)
    - [`encodingLength`](#encodinglength)
    - [`encode`](#encode)
    - [`encodeIterable`](#encodeiterable)
    - [`encodeAsyncIterable`](#encodeasynciterable)
    - [`CBOREncoderStream`](#cborencoderstream)
  - [Decoding](#decoding)
    - [`DecodeOptions`](#decodeoptions)
    - [`decode`](#decode)
    - [`decodeIterable`](#decodeiterable)
    - [`AsyncDecodeOptions`](#asyncdecodeoptions)
    - [`decodeAsyncIterable`](#decodeasynciterable)
    - [`CBORDecoderStream`](#cbordecoderstream)
- [Value mapping](#value-mapping)
- [Testing](#testing)
- [Benchmarks](#benchmarks)
- [Contributing](#contributing)
- [License](#license)

## Install

```bash
npm i microcbor
```
or
```bash
bun add microcbor
```

## Usage

```typescript
import { encode, decode } from "microcbor"

const data = encode({ a: 5, b: "hello world" })

console.log(data)
// Uint8Array(18) [
//   162,  97,  97,   5,  97,  98,
//   107, 104, 101, 108, 108, 111,
//    32, 119, 111, 114, 108, 100
// ]

console.log(decode(data))
// { a: 5, b: 'hello world' }
```

## API

### CBOR Values

```ts
declare type CBORValue =
  | undefined
  | null
  | boolean
  | number
  | string
  | Uint8Array
  | CBORArray
  | CBORMap

interface CBORArray extends Array<CBORValue> {}
interface CBORMap {
  [key: string]: CBORValue
}
```

### Encoding

#### `EncodeOptions`

```ts
export interface EncodeOptions<T = CBORValue> {
  /**
   * Allow `undefined`
   * @default true
   */
  allowUndefined?: boolean

  /**
   * Re-use the same underlying ArrayBuffer for all yielded chunks.
   * If this is enabled, the consumer must copy each chunk content
   * themselves to a new buffer if they wish to keep it.
   * This mode is useful for efficiently hashing objects without
   * ever allocating memory for the entire encoded result.
   * @default false
   */
  chunkRecycling?: boolean

  /**
   * Maximum chunk size
   * @default 4096
   */
  chunkSize?: number

  /**
   * Minimum bitsize for floating-point numbers: 16, 32, or 64
   * @default 16
   */
  minFloatSize?: (typeof FloatSize)[keyof typeof FloatSize]

  /**
   * Function to remap/validate object keys while encoding
   * @param key Original object key
   * @throws Error if key is invalid
   * @returns An optional replacement key string
   */
  onKey?: (key: string) => string|void

  /**
   * Function to validate/transform/replace values while encoding
   * @param value Value to validate/transform/replace
   * @param keyPath Array of keys describing the access path to this value
   * @throws Error if value is invalid
   * @returns An optional replacement value to use
   */
  onValue?: (value: T, keyPath: (string|number)[]) => CBORValue|void
}
```

#### `encodingLength`

```ts
/**
 * Calculate the byte length that a value will encode into
 * without actually allocating anything.
 */
export function encodingLength(
  value: CBORValue,
  options?: EncodeOptions,
): number
```

#### `encode`

```ts
/**
 * Encode a single CBOR value.
 * @param value Value to encode
 * @param options Encode options
 * options.chunkRecycling has no effect here.
 */
export function encode<T extends CBORValue>(
  value: T,
  options?: EncodeOptions
): Uint8Array
export function encode<T>(
  value: T,
  options: WithRequired<EncodeOptions<Flatten<NoInfer<T>>>, "onValue">
): Uint8Array
```

#### `encodeIterable`

```ts
/** Encode an iterable of CBOR values into an iterable of Uint8Array chunks */
export function* encodeIterable<T extends CBORValue>(
  source: Iterable<T>,
  options?: EncodeOptions
): IterableIterator<Uint8Array>
export function* encodeIterable<T>(
  source: Iterable<T>,
  options: WithRequired<EncodeOptions<Flatten<NoInfer<T>>>, "onValue">
): IterableIterator<Uint8Array>
```

#### `encodeAsyncIterable`

```ts
/** Encode an async iterable of CBOR values into an async iterable of Uint8Array chunks */
export async function* encodeAsyncIterable<T extends CBORValue>(
  source: AsyncIterable<T>,
  options?: EncodeOptions
): AsyncIterableIterator<Uint8Array>
export async function* encodeAsyncIterable<T>(
  source: AsyncIterable<T>,
  options: WithRequired<EncodeOptions<Flatten<NoInfer<T>>>, "onValue">
): AsyncIterableIterator<Uint8Array>
```

#### `CBOREncoderStream`

```ts
/**
 * Encode a Web Streams API ReadableStream.
 * options.chunkRecycling has no effect here.
 */
export class CBOREncoderStream<T = CBORValue> {
  readable: ReadableStream<Uint8Array>
  writable: WritableStream<T>

  public constructor(...[options]: T extends CBORValue
    ? []|[EncodeOptions]
    : [WithRequired<EncodeOptions<Flatten<NoInfer<T>>>, "onValue">]
  )
}
```

### Decoding

#### `DecodeOptions`

```ts
export interface DecodeOptions<T = CBORValue> {
  /**
   * Allow `undefined`
   * @default true
   */
  allowUndefined?: boolean

  /**
   * Minimum bitsize for floating-point numbers: 16, 32, or 64
   * @default 16
   */
  minFloatSize?: (typeof FloatSize)[keyof typeof FloatSize]

  /**
   * Function to remap/validate object keys while decoding
   * @param decodeKey Function to decode original object key
   * @param length Key length to validate pre-decoding
   * @throws Error if length/key is invalid
   * @returns An optional replacement key string
   */
  onKey?: (decodeKey: () => string, length: number) => string|void

  /**
   * Function to validate/transform/replace values while decoding
   * @param decodeValue Function to decode value
   * @param length Value length/size to validate pre-decoding
   * @param type Value type (e.g. 'number', 'string', 'Uint8Array'...)
   * @param keyPath Array of keys describing the access path to this value
   * @throws Error if length/value is invalid
   * @returns An optional replacement value to use
   */
  onValue?: (
    decodeValue: () => CBORValue,
    length: number,
    type: string,
    keyPath: (string|number)[]
  ) => T|void
}
```

#### `decode`

```ts
/*
 * Decode a single CBOR value
 * @param data Data to decode
 * @param options Decode options
 */
export function decode<T = CBORValue>(...[data, options]: T extends CBORValue
  ? ([Uint8Array]|[Uint8Array, DecodeOptions])
  : [Uint8Array, WithRequired<DecodeOptions<Flatten<NoInfer<T>>>, "onValue">]
): T
```

#### `decodeIterable`

```ts
/**
 * Decode an iterable of Uint8Array chunks into an iterable of CBOR values
 * @param source Iterable of Uint8Array chunks
 * @param options Decode options
 */
export function* decodeIterable<T = CBORValue>(...[source, options]: T extends CBORValue
  ? ([Iterable<Uint8Array>]|[Iterable<Uint8Array>, DecodeOptions])
  : [Iterable<Uint8Array>, WithRequired<DecodeOptions<Flatten<NoInfer<T>>>, "onValue">]
): IterableIterator<T>
```

#### `AsyncDecodeOptions`

```ts
export interface AsyncDecodeOptions<T = CBORValue> extends Omit<DecodeOptions, "onKey"|"onValue"> {
  /**
   * Function to remap/validate object keys while decoding
   * (async version that works with AsyncIterable and streams)
   * @param decodeKey Function to decode original object key (async)
   * @param length Key length to validate pre-decoding
   * @throws Error if length/key is invalid
   * @returns An optional replacement key string
   */
  onKey?: (
    decodeKey: () => Awaitable<string>,
    length: number
  ) => Awaitable<string|void>

  /**
   * Function to validate/transform/replace values while decoding
   * (async version that works with AsyncIterable and streams)
   * @param decodeValue Function to decode value (async)
   * @param length Value length/size to validate pre-decoding
   * @param type Value type (e.g. 'number', 'string', 'Uint8Array'...)
   * @param keyPath Array of keys describing the access path to this value
   * @throws Error if length/value is invalid
   * @returns An optional replacement value to use
   */
  onValue?: (
    decodeValue: () => Awaitable<CBORValue>,
    length: number,
    type: string,
    keyPath: (string|number)[]
  ) => Awaitable<T|void>

  /** Callback function when the decoder requires more data */
  onPull?: () => void
}
```

#### `decodeAsyncIterable`

```ts
/**
 * Decode an async iterable of Uint8Array chunks into an async iterable of CBOR values
 * @param source Async iterable of Uint8Array chunks
 * @param options Decode options
 */
export async function* decodeAsyncIterable<T = CBORValue>(...[source, options]: T extends CBORValue
  ? ([AsyncIterable<Uint8Array>]|[AsyncIterable<Uint8Array>, AsyncDecodeOptions])
  : [AsyncIterable<Uint8Array>, WithRequired<AsyncDecodeOptions<Flatten<NoInfer<T>>>, "onValue">]
): AsyncIterableIterator<T>
```

#### `CBORDecoderStream`

```ts
/** Decode a Web Streams API ReadableStream */
export class CBORDecoderStream<T = CBORValue> {
  readable: ReadableStream<T>
  writable: WritableStream<Uint8Array>

  constructor(...[options]: T extends CBORValue
    ? []|[AsyncDecodeOptions]
    : [WithRequired<AsyncDecodeOptions<Flatten<NoInfer<T>>>, "onValue">]
  )
}
```

## Unsafe integer handling

- JavaScript integers below `Number.MIN_SAFE_INTEGER` or greater than `Number.MAX_SAFE_INTEGER` will encode as CBOR floating-point numbers, as per the [suggestion in the CBOR spec](https://www.rfc-editor.org/rfc/rfc8949.html#name-converting-from-json-to-cbo).
- decoding **CBOR integers** less than `Number.MIN_SAFE_INTEGER` (major type 1 with uint64 argument greater than `2^53-2`) or greater than `Number.MAX_SAFE_INTEGER` (major type 0 with uint64 argument greater than `2^53-1`) **will throw an error**. The error will be an instance of `UnsafeIntegerError` and will have the out-of-range value as a readonly `.value: bigint` property.

```typescript
declare class UnsafeIntegerError extends RangeError {
  readonly value: bigint
}
```

## Value mapping

| CBOR major type              | JavaScript      | notes                                                    |
| ---------------------------- | --------------- | -------------------------------------------------------- |
| `0` (non-negative integer)   | `number`        | decoding throws an `UnsafeIntegerError` on unsafe values |
| `1` (negative integer)       | `number`        | decoding throws an `UnsafeIntegerError` on unsafe values |
| `2` (byte string)            | `Uint8Array`    |                                                          |
| `3` (UTF-8 string)           | `string`        |                                                          |
| `4` (array)                  | `Array`         |                                                          |
| `5` (map)                    | `Object`        | decoding throws an error on non-string keys              |
| `6` (tagged item)            | **Unsupported** |                                                          |
| `7` (floating-point numbers) | `number`        |                                                          |
| `7` (booleans)               | `boolean`       |                                                          |
| `7` (null)                   | `null`          |                                                          |
| `7` (undefined)              | `undefined`     |                                                          |

## Key mapping

`onKey()` provides a way to remap object keys during encoding/decoding, allowing to reduce payload size or add a layer of obfuscation. It can also be used to check for abnormal key lengths, aborting the operation early and saving resources.

Example:

```ts
import { encode, decode } from "microcbor"

const keys = ["firstName", "lastName", "emailAddress", ...]

const encoded = encode(
  { firstName: "John", lastName: "Doe", emailAddress: "john@example.com" },
  { onKey: (key) => keys.indexOf(key) + "" }
)

const decoded = decode(encoded, {
  onKey: (decodeKey, length) => {
    if (length > 30) throw new Error("Key length is too long")
    return keys[+decodeKey()]
  }
})
```

## Value validation and transformation

`onValue()` enables the validation of values and their lengths during decoding, allowing to catch invalid data early in the process. Here is a very basic example on how it could be done using Zod:

```ts
import { encode, decode, type CBORMap } from "microcbor"
import { z, type ZodObject, type ZodOptional, type ZodString } from "zod"

const UserSchema = z.object({
  id: z.number().int().positive(),
  email: z.email().min(5).max(19),
  profile: z.object({
    age: z.number().int().min(0).max(150).optional(),
    createdAt: z.number().positive()
  })
})

type User = z.infer<typeof UserSchema>

const user: User = {
  id: 1234,
  email: "dummy@example.com",
  profile: {
    age: 30,
    createdAt: Date.now()
  }
}

const encoded = encode(user)
console.log(encoded)

const decoded = decode(encoded, {
  onValue: (decodeValue, length, type, keyPath) => {
    let zodVal: unknown = UserSchema
    for (const key of keyPath) {
      zodVal = (zodVal as ZodObject)?.shape?.[key]
      while ((zodVal as ZodOptional)?.unwrap)
        zodVal = (zodVal as ZodOptional).unwrap()
      if (!zodVal) throw new Error("Unknown property")
    }

    switch(type) {
      case "string": {
        const zodStr = zodVal as ZodString
        if (zodStr.type !== type) throw new Error("Incorrect value type")
        const { minimum, maximum } = zodStr._zod.bag
        if (minimum !== undefined && length < minimum) throw new Error("String too short")
        if (maximum !== undefined && length > maximum) throw new Error("String too long")
        zodStr.parse(decodeValue() as string)
        break
      }
      case "object": {
        const zodObj = zodVal as ZodObject
        const keys = Object.entries(zodObj.shape)
          .filter(([_, val]) => !val.isOptional())
          .map(([key]) => key)
        if (length < keys.length) throw new Error("Missing properties")
        const object = decodeValue() as CBORMap
        for (const key of keys)
          if (!(key in object)) throw new Error("Missing properties")
        break
      }
      default:
        (zodVal as ZodObject).parse(decodeValue())
    }
  }
})
console.log(decoded)
```

`onValue()` can also be used to transform values on the fly. Here is an example for converting between Dates and timestamps:

```ts
import { encode, decode } from "microcbor"

const user = {
  id: 1234,
  email: "dummy@example.com",
  profile: {
    age: 30,
    createdAt: new Date()
  }
}

const encoded = encode(user, {
  onValue: (value, _keyPath) => {
    if (value instanceof Date) return +value
  }
})
console.log(encoded)

const decoded = decode<typeof user>(encoded, {
  onValue: (decodeValue, _length, type, keyPath) => {
    if (type === "number" && keyPath.join(".") === "profile.createdAt")
      return new Date(+decodeValue())
  }
})
console.log(decoded)
```

## Testing

Tests use [AVA](https://github.com/avajs/ava) and live in the [test](./test/) directory. Tests use [node-cbor](https://github.com/hildjj/node-cbor/) to validate encoding results. More tests are always welcome!

```
npm run test
```

## Comparison to node-cbor

- microcbor runs isomorphically on the web, in Node, and in Deno. node-cbor ships a separate cbor-web package.
- microcbor encodes `Uint8Array` values as CBOR byte strings (major type 2). node-cbor encodes `Uint8Array` values as tagged type arrays (major type 6 / RFC 8746), and encodes NodeJS `Buffer` values as CBOR byte strings (major type 2).
- microcbor uses async iterables for its streaming API. node-cbor uses NodeJS streams.
- microcbor is about **4x faster** than node-cbor at canonical encoding, ~2x faster than node-cbor's default non-canonical encoding, and ~1.5x faster than node-cbor at decoding.

```
microcbor % npm run test -- test/benchmarks.test.ts

> microcbor@0.4.0 test
> ava test/benchmarks.test.ts


  ✔ time encode() (237ms)
    ℹ microcbor: {
        avg: 0.2836770999999993,
        std: 0.1553461595001637,
      } (ms)
    ℹ node-cbor: {
        avg: 0.47247252999999945,
        std: 0.6099837601508338,
      } (ms)
    ℹ node-cbor (canonical): {
        avg: 0.9973837600000031,
        std: 1.203792591464195,
      } (ms)
    ℹ JSON.stringify: {
        avg: 0.009709539999999493,
        std: 0.0014329558361671918,
      } (ms)
  ✔ time decode()
    ℹ microcbor: {
        avg: 0.19635871000000235,
        std: 0.35634472331099276,
      } (ms)
    ℹ node-cbor: {
        avg: 0.35364794999999843,
        std: 0.31256985912702206,
      } (ms)
    ℹ JSON.parse: {
        avg: 0.018565019999997504,
        std: 0.004339636959421219,
      } (ms)
  ─

  2 tests passed
```

## Contributing

I don't expect to add any additional features to this library. But if you have suggestions for better interfaces, find a bug, or would like to add more tests, please open an issue to discuss it!

## License

MIT © 2021 Joel Gustafson
