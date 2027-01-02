// Use the enhanced surface on first use. Existing files carry no model flag.
import { create as createKit } from './hand-core.js'
export { validate } from './hand-core.js'
export function create(data, enhanced = true) { return createKit(data, enhanced) }
