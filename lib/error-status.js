'use strict'

const {
  kReplyHasStatusCode
} = require('./symbols')

// Reads `statusCode` and `status` from an error without letting a throwing
// getter, a symbol, a `BigInt` or any other non-numeric value escape as an
// uncaught exception. Returns a usable status code (a number from 400 to 599)
// or `undefined` when none can be read safely.
function getErrorStatusCode (err) {
  if (err == null) return undefined
  let statusCode
  try {
    statusCode = err.statusCode
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode <= 599) {
      return statusCode
    }
  } catch {}
  try {
    statusCode = err.status
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode <= 599) {
      return statusCode
    }
  } catch {}
  return undefined
}

function setErrorStatusCode (reply, err) {
  if (!reply[kReplyHasStatusCode] || reply.statusCode === 200) {
    reply.code(getErrorStatusCode(err) ?? 500)
  }
}

module.exports = { setErrorStatusCode, getErrorStatusCode }
