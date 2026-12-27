import { expect, test } from 'vitest'
import { channelPage, discover, read } from '../electron/feeds.cjs'
const ID = 'UCXUPKJO5MZQN11PqgIvyuvQ', FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${ID}`
const lock = (id, title, ago, type = 'VIDEO') => ({ richItemRenderer: { content: { lockupViewModel: { contentId: id, contentType: `LOCKUP_CONTENT_TYPE_${type}`, metadata: { lockupMetadataViewModel: { title: { content: title }, metadata: { rows: [{ text: { content: '3.1M' }, accessibilityLabel: '3.1 million views' }, { text: { content: '2d ago' }, accessibilityLabel: ago }] } } } } } } })
const PAGE = `<html>"externalId":"${ID}"<script>var ytInitialData = ${JSON.stringify({ metadata: { channelMetadataRenderer: { title: 'Ana' } }, contents: [lock('aaaaaaaaaaa', 'Um', '2 days ago'), lock('bbbbbbbbbbb', 'Dois', '3 hours ago'), lock('ccccccccccc', 'Estreia', 'Premieres soon'), lock('PLxxxxxxxxx', 'Lista', '1 day ago', 'PLAYLIST'), { videoRenderer: { videoId: 'ddddddddddd', title: { runs: [{ text: 'Antigo' }] }, publishedTimeText: { simpleText: '1 year ago' } } }] })};</script></html>`
const down = async (u) => { if (/feeds/.test(u)) throw new Error('O site respondeu 503.'); return PAGE }

test('a página do canal vira a mesma lista de vídeos', () => {
  const { name, items } = channelPage(PAGE, { url: FEED, name: 'Ana' }, 1e12)
  expect(name).toBe('Ana')
  expect(items.map((i) => [i.id, i.title, (1e12 - i.date) / 36e5])).toEqual([['aaaaaaaaaaa', 'Um', 48], ['bbbbbbbbbbb', 'Dois', 3], ['ddddddddddd', 'Antigo', 8760]])
  expect(items[0]).toMatchObject({ kind: 'video', from: FEED, source: 'Ana' })
  expect(channelPage('<html></html>', { url: FEED }).items).toEqual([])
})
test('com a lista do YouTube fora do ar, os vídeos e o canal ainda chegam', async () => {
  expect((await read({ url: FEED, name: 'Ana' }, down)).length).toBe(3)
  expect(await discover('@ana', down)).toEqual({ name: 'Ana', url: FEED, on: true })
  expect(await discover(`https://www.youtube.com/channel/${ID}`, down)).toEqual({ name: 'Ana', url: FEED, on: true })
  await expect(read({ url: 'https://exemplo.com/rss', name: 'x' }, async () => { throw new Error('O site respondeu 503.') })).rejects.toThrow('503')
})
