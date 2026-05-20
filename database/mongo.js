/**
 * Copyright (c) 2019, Massachusetts Institute of Technology (MIT)
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice, this
 * list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 * this list of conditions and the following disclaimer in the documentation
 * and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 * may be used to endorse or promote products derived from this software without
 * specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
 * FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
 * OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
 * OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

'use strict';

const fs = require('fs');
const { MongoClient } = require('mongodb');

const dbHost = process.env.DB_HOST || 'localhost';
const dbPort = parseInt(process.env.DB_PORT, 10) || 27017;
const dbUser = process.env.DB_USER;
const dbPass = process.env.DB_PASS;
const dbName = process.env.DB_NAME || 'dcchess';

// encodeURIComponent prevents special chars in credentials from breaking the URI;
// omit the auth clause entirely when credentials aren't set
const authority = (dbUser && dbPass)
  ? `${encodeURIComponent(dbUser)}:${encodeURIComponent(dbPass)}@`
  : '';
const mongoUri = `mongodb://${authority}${dbHost}:${dbPort}/${dbName}`;

// TLS options — enabled when DB_TLS=true.
// See docs/mongodb-tls.md for cert generation and Docker setup.
function buildTlsOptions() {
  if (process.env.DB_TLS !== 'true') return {};
  const opts = { tls: true };
  if (process.env.DB_TLS_CA) {
    opts.tlsCAFile = process.env.DB_TLS_CA;
  }
  if (process.env.DB_TLS_CERT) {
    opts.tlsCertificateKeyFile = process.env.DB_TLS_CERT;
  }
  // In dev, allow self-signed certs when DB_TLS_ALLOW_INVALID_CERTS=true.
  // Never set this in production.
  if (process.env.DB_TLS_ALLOW_INVALID_CERTS === 'true') {
    opts.tlsAllowInvalidCertificates = true;
    opts.tlsAllowInvalidHostnames = true;
  }
  return opts;
}

let _client;

module.exports = {
  init: async function (callback) {
    console.log('Initializing Mongo connection... please wait...');
    const hrstart = process.hrtime();
    const tlsOpts = buildTlsOptions();
    if (tlsOpts.tls) {
      console.log('  TLS enabled for MongoDB connection');
    }
    try {
      _client = await MongoClient.connect(mongoUri, tlsOpts);
      const hrend = process.hrtime(hrstart);
      console.log(`\tInit took ${hrend[0]}s ${Math.round(hrend[1] / 1000000)}ms`);
    } catch (err) {
      return callback(err);
    }
    // TTL index: games auto-expire after 90 days (7,776,000 seconds).
    // createIndex is idempotent — safe to call on every startup.
    try {
      await _client.db(dbName).collection('games').createIndex(
        { createdAt: 1 },
        { expireAfterSeconds: 15552000, background: true }
      );
    } catch (e) {
      console.warn('[mongo] TTL index setup failed (non-fatal):', e.message);
    }
    callback(null);
  },

  getDb: function () {
    return _client;
  },
};
