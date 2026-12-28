import { expect, test } from 'vitest'
import { pictureBlob, pictureUrl } from '../src/game/picture.js'

test('a data picture becomes a blob with the same bytes, and an address pages may show', async () => {
  const data = `data:image/jpeg;base64,${btoa('paper\u00ff')}`
  const blob = pictureBlob(data)
  expect(blob.type).toBe('image/jpeg')
  expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([112, 97, 112, 101, 114, 255])
  expect(pictureUrl(data)).toMatch(/^blob:/)
})
