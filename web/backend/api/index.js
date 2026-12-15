/**
 * ============================================================================
 * Vercel Serverless Function Entry Point (api/index.js)
 * ============================================================================
 * 
 * Fungsi File:
 * 1. Menjadi handler serverless function untuk hosting Vercel.
 * 2. Memastikan Vercel bundler/nft (Node File Trace) mendeteksi dan mengemas
 *    driver 'mysql2' ke dalam bundle runtime produksi.
 * 3. Mengekspor instance Express app dari app.js.
 * ============================================================================
 */

// Memaksa bundler Vercel mengikutsertakan driver database mysql2
require('mysql2');

const app = require('../app');

// Ekspor handler serverless untuk Vercel
module.exports = app;
