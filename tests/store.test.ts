import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, test } from 'vitest'
import { createStore } from '../src/data/store'
import { emptyCollection } from '../src/domain/types'
import { fakeRemote } from './fakeRemote'
import { sample, volume } from './fixtures'

let n = 0
const setup = (data = sample()) => {
  const remote = fakeRemote(data)
  return { remote, store: createStore(remote, `prueba-${n++}`) }
}

describe('copia local', () => {
  let env: ReturnType<typeof setup>
  beforeEach(async () => {
    env = setup()
    await env.store.sync()
  })

  test('sincronizar trae toda la colección', async () => {
    expect((await env.store.read()).volumes).toHaveLength(sample().volumes.length)
  })

  test('si la sincronización falla, la copia local se conserva', async () => {
    env.remote.offline = true
    await expect(env.store.sync()).rejects.toThrow()
    expect((await env.store.read()).series).toHaveLength(3)
  })

  test('guardar escribe en el servidor y en local', async () => {
    await env.store.save('volumes', [volume({ edition_id: 'ber-max', number: 17 })])
    expect(env.remote.data.volumes.some((v) => v.id === 'ber-max-17')).toBe(true)
    expect((await env.store.read()).volumes.some((v) => v.id === 'ber-max-17')).toBe(true)
  })

  test('sin conexión no guarda nada, tampoco en local', async () => {
    env.remote.offline = true
    await expect(env.store.save('volumes', [volume({ edition_id: 'ber-max', number: 17 })])).rejects.toThrow()
    expect((await env.store.read()).volumes.some((v) => v.id === 'ber-max-17')).toBe(false)
  })

  test('borrar una serie arrastra ediciones y tomos', async () => {
    await env.store.remove('series', ['ber'])
    const local = await env.store.read()
    expect(local.editions.map((e) => e.id)).not.toContain('ber-max')
    expect(local.volumes.some((v) => v.edition_id === 'ber-max')).toBe(false)
  })

  test('borrar una estantería deja los tomos sin ubicar', async () => {
    await env.store.remove('shelves', ['e1'])
    const local = await env.store.read()
    expect(local.boards).toEqual([])
    expect(local.volumes.every((v) => v.board_id === null)).toBe(true)
    expect(local.volumes).toHaveLength(sample().volumes.length)
  })

  test('un guardado durante la sincronización no se pierde', async () => {
    const original = env.remote.fetchAll
    let release = () => {}
    let reached = () => {}
    const alreadyRead = new Promise<void>((resolve) => (reached = resolve))
    const gate = new Promise<void>((resolve) => (release = resolve))
    env.remote.fetchAll = (async (table) => {
      const rows = await original(table)
      if (table === 'volumes') {
        reached()
        await gate
      }
      return rows
    }) as typeof original

    const syncing = env.store.sync()
    await alreadyRead
    const saving = env.store.save('volumes', [volume({ edition_id: 'ber-max', number: 17 })])
    setTimeout(release, 20)
    await Promise.all([syncing, saving])

    expect((await env.store.read()).volumes.some((v) => v.id === 'ber-max-17')).toBe(true)
  })

  test('importar sustituye todo; borrar todo es importar una colección vacía', async () => {
    await env.store.replaceAll(emptyCollection())
    expect(await env.store.read()).toEqual(emptyCollection())
    await env.store.replaceAll(sample())
    expect(env.remote.data.volumes).toHaveLength(sample().volumes.length)
    expect((await env.store.read()).series).toHaveLength(3)
  })
})
