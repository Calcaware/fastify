'use strict'

const { test } = require('node:test')
const { subscribe } = require('node:diagnostics_channel')
const Fastify = require('..')
const { getErrorStatusCode, setErrorStatusCode } = require('../lib/error-status')
const Request = require('../lib/request')
const Reply = require('../lib/reply')

function buildReply (statusCode = 200) {
  const response = { statusCode }
  const context = { config: { onSend: [] }, schema: {}, _parserOptions: {}, server: {} }
  const request = new Request(null, null, null, null, null, context)
  return new Reply(response, request)
}

test('getErrorStatusCode returns undefined for null and undefined errors', t => {
  t.assert.strictEqual(getErrorStatusCode(null), undefined)
  t.assert.strictEqual(getErrorStatusCode(undefined), undefined)
})

test('getErrorStatusCode returns undefined when the statusCode getter throws', t => {
  const err = new Error('original')
  Object.defineProperty(err, 'statusCode', { get: () => { throw new Error('getter') } })
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
})

test('getErrorStatusCode returns undefined for a symbol statusCode', t => {
  const err = new Error('original')
  Object.defineProperty(err, 'statusCode', { value: Symbol('404') })
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
})

test('getErrorStatusCode returns undefined for an object without a prototype as statusCode', t => {
  const err = new Error('original')
  Object.defineProperty(err, 'statusCode', { value: Object.create(null) })
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
})

test('getErrorStatusCode returns undefined for a BigInt statusCode', t => {
  const err = new Error('original')
  Object.defineProperty(err, 'statusCode', { value: 503n })
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
})

test('getErrorStatusCode returns undefined for out of range status codes', t => {
  const err = new Error('original')
  err.statusCode = 200
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
  err.statusCode = 399
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
  err.statusCode = 600
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
})

test('getErrorStatusCode returns a valid statusCode', t => {
  const err = new Error('original')
  err.statusCode = 404
  t.assert.strictEqual(getErrorStatusCode(err), 404)
})

test('getErrorStatusCode falls back to status when statusCode is not usable', t => {
  const err = new Error('original')
  err.statusCode = 200
  err.status = 502
  t.assert.strictEqual(getErrorStatusCode(err), 502)
})

test('getErrorStatusCode returns undefined when the status getter throws', t => {
  const err = new Error('original')
  err.statusCode = 200
  Object.defineProperty(err, 'status', { get: () => { throw new Error('getter') } })
  t.assert.strictEqual(getErrorStatusCode(err), undefined)
})

test('setErrorStatusCode defaults to 500 when the status cannot be read', t => {
  const reply = buildReply(200)
  const err = new Error('original')
  Object.defineProperty(err, 'statusCode', { get: () => { throw new Error('getter') } })
  setErrorStatusCode(reply, err)
  t.assert.strictEqual(reply.statusCode, 500)
})

test('setErrorStatusCode uses a valid statusCode from the error', t => {
  const reply = buildReply(200)
  const err = new Error('original')
  err.statusCode = 404
  setErrorStatusCode(reply, err)
  t.assert.strictEqual(reply.statusCode, 404)
})

test('setErrorStatusCode does not override a status code already set on the reply', t => {
  const reply = buildReply(200)
  reply.code(404) // marks the status as explicitly set
  const err = new Error('original')
  err.statusCode = 500
  setErrorStatusCode(reply, err)
  t.assert.strictEqual(reply.statusCode, 404)
})

// Regression test for https://github.com/fastify/fastify/issues/7410:
// an error whose `statusCode`/`status` getter throws must not crash the
// process when a tracing subscriber is attached, and must reply 500 with the
// original error instead of a wrong 200.
test('async handler throwing an error with a throwing statusCode getter replies 500 with a tracing subscriber', async t => {
  subscribe('tracing:fastify.request.handler:error', () => {})

  const app = Fastify()
  t.after(() => app.close())

  app.get('/async', async () => {
    const err = new Error('original')
    Object.defineProperty(err, 'statusCode', { get: () => { throw new Error('getter') } })
    throw err
  })

  app.get('/sync', () => {
    const err = new Error('original')
    Object.defineProperty(err, 'statusCode', { get: () => { throw new Error('getter') } })
    throw err
  })

  await app.ready()

  const asyncRes = await app.inject('/async')
  t.assert.strictEqual(asyncRes.statusCode, 500)
  t.assert.strictEqual(JSON.parse(asyncRes.body).message, 'original')

  const syncRes = await app.inject('/sync')
  t.assert.strictEqual(syncRes.statusCode, 500)
  t.assert.strictEqual(JSON.parse(syncRes.body).message, 'original')
})
