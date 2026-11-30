import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMovementWriter, MovementWriteError } from '../src/app/movement-intent.ts'

test('lost response preserves key and immutable payload; new legitimate intent gets a new key', async () => {
  const writes: Array<{input: object; key: string}> = []
  let sequence = 0
  const writer = createMovementWriter(async (input, key) => {
    writes.push({input:structuredClone(input),key})
    if(writes.length === 1) throw new Error('response lost after commit')
  }, async () => 'records', () => undefined, () => String(++sequence))
  const draft = {amount:11,description:'a'}
  await assert.rejects(writer.save(draft), e => e instanceof MovementWriteError && e.state === 'uncertain')
  draft.amount = 999
  await assert.rejects(writer.save(draft), /Resuelve/)
  assert.equal(writes.length,1)
  await writer.save({amount:11,description:'a'})
  assert.deepEqual(writes[0],writes[1])
  assert.equal(writer.state,'completed')
  await writer.save({amount:11,description:'a'})
  assert.notEqual(writes[2].key,writes[1].key)
})

test('confirmed write and failed refresh retries only the read, even across multiple failures', async () => {
  let writes=0, reads=0
  const writer=createMovementWriter(async()=>{writes++},async()=>{if(++reads<3)throw new Error('read offline');return 'ok'},()=>undefined)
  await assert.rejects(writer.save({amount:13}),/Movimiento guardado/)
  assert.equal(writer.state,'refresh-pending')
  await assert.rejects(writer.save({amount:13}),/Movimiento guardado/)
  assert.equal(await writer.save({amount:13}),'ok')
  assert.equal(writes,1)
  assert.equal(reads,3)
})

test('concurrent submits are blocked and sending/confirmed states are distinct', async () => {
  let release!:()=>void
  const wait=new Promise<void>(resolve=>{release=resolve})
  let writes=0
  const writer=createMovementWriter(async()=>{writes++;await wait},async()=>{assert.equal(writer.state,'confirmed');return 'ok'},()=>undefined)
  const first=writer.save({amount:1})
  assert.equal(writer.state,'sending')
  await assert.rejects(writer.save({amount:1}),/ya se está enviando/)
  release();await first
  assert.equal(writes,1)
})

test('definitive rejection releases intent; unavailable/auth failure after uncertainty does not', async () => {
  let failure='validation', seq=0
  const keys:string[]=[]
  const writer=createMovementWriter(async(_,key)=>{keys.push(key);throw new Error(failure)},async()=>true,error=>(error as Error).message==='validation'?'Datos inválidos':undefined,()=>String(++seq))
  await assert.rejects(writer.save({amount:0}),/Datos inválidos/)
  assert.equal(writer.state,'rejected')
  failure='network'
  await assert.rejects(writer.save({amount:11}),/No se pudo confirmar/)
  failure='validation'
  await assert.rejects(writer.save({amount:11}),/No se pudo confirmar/)
  assert.equal(keys[1],keys[2])
  assert.notEqual(keys[0],keys[1])
})
