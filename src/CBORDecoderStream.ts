import { Decoder, type AsyncDecodeOptions } from "./decodeAsyncIterable.js"
import { createTransformWithBackpressure } from "./utils.js"
import type { WithRequired, Flatten, NoInfer } from "./utils.js"
import type { CBORValue } from "./types.js"

/** Decode a Web Streams API ReadableStream */
export class CBORDecoderStream<T = CBORValue> {
	readable!: ReadableStream<T>
	writable!: WritableStream<Uint8Array>

	constructor(...[options = {}]: T extends CBORValue
		? []|[AsyncDecodeOptions]
		: [WithRequired<AsyncDecodeOptions<Flatten<NoInfer<T>>>, "onValue">]
	) {
		let transformResolve: (() => void) | null = null
		const { writable, readable: readable_ } = new TransformStream<Uint8Array>(
			{
				transform(chunk, controller) {
					console.log('transform', chunk.length, controller.desiredSize)
					return new Promise<void>((resolve) => {
						transformResolve = () => {
							transformResolve = null
							resolve()
						}
						controller.enqueue(chunk)
					})
				}
			},
			{ highWaterMark: 1 },
			{ highWaterMark: 1 }
		)

		const { readable, writable: writable_ } = createTransformWithBackpressure<undefined, T>(
			async function pipe(_, enqueue) {
				const decoder = new Decoder(readable_.values(), {
					...options,
					onPull: () => transformResolve?.()
				} as AsyncDecodeOptions)
				for await (const value of decoder) {
					await enqueue(value as T)
				}
				writer.close() // Close stream
			}
		)

		const writer = writable_.getWriter()
		writer.write(undefined) // Jump-start stream

		return { readable, writable }
	}
}
