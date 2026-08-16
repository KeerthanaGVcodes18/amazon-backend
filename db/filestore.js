/**
 * filestore.js
 * ------------------------------------------------------------------
 * A minimal file-system-backed "NoSQL" document store.
 *
 * Design:
 *   /data/nosql/<collection>/<id>.json     <- one JSON doc per record
 *   /data/nosql/index/<collection>.json    <- flat in-memory-style index
 *                                              rebuilt on every write,
 *                                              used to make search fast
 *                                              without scanning every file.
 *
 * Semantics (deliberately named after HTTP verbs, since the collection
 * behaves like a REST resource):
 *   post(collection, data)        -> create a NEW document, id auto-generated
 *   put(collection, id, data)     -> create OR fully replace a document at id
 *   get(collection, id)           -> read one document
 *   getAll(collection)            -> read every document in a collection
 *   patch(collection, id, partial)-> shallow-merge update
 *   remove(collection, id)        -> delete a document
 *   query(collection, predicateFn)-> filter documents (used for search)
 *
 * This is intentionally dependency-free (uses only Node's fs module) so
 * it demonstrates the "raw file system as a NoSQL store" pattern asked
 * for, while still being safe for concurrent reads via atomic writes
 * (write-to-temp-file then rename).
 * ------------------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', 'data', 'nosql');
const INDEX_DIR = path.join(ROOT, 'index');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function collectionDir(collection) {
  const dir = path.join(ROOT, collection);
  ensureDir(dir);
  return dir;
}

function docPath(collection, id) {
  return path.join(collectionDir(collection), `${id}.json`);
}

function indexPath(collection) {
  ensureDir(INDEX_DIR);
  return path.join(INDEX_DIR, `${collection}.json`);
}

// Atomic write: write to a temp file in the same dir, then rename.
// Avoids readers ever seeing a half-written file.
function atomicWriteJSON(filePath, obj) {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function readJSON(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

/** Rebuild the flat index for a collection from the docs on disk. */
function rebuildIndex(collection) {
  const dir = collectionDir(collection);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
  const index = files.map(f => {
    const doc = readJSON(path.join(dir, f));
    return doc;
  });
  atomicWriteJSON(indexPath(collection), index);
  return index;
}

/** POST — create a new document, auto-generating an id. */
function post(collection, data) {
  const id = data.id || crypto.randomUUID();
  const doc = { ...data, id, _createdAt: new Date().toISOString(), _updatedAt: new Date().toISOString() };
  atomicWriteJSON(docPath(collection, id), doc);
  rebuildIndex(collection);
  return doc;
}

/** PUT — create or fully replace the document at a known id. */
function put(collection, id, data) {
  const existing = get(collection, id);
  const doc = {
    ...data,
    id,
    _createdAt: existing ? existing._createdAt : new Date().toISOString(),
    _updatedAt: new Date().toISOString(),
  };
  atomicWriteJSON(docPath(collection, id), doc);
  rebuildIndex(collection);
  return doc;
}

/** PATCH — shallow merge update. */
function patch(collection, id, partial) {
  const existing = get(collection, id);
  if (!existing) return null;
  const doc = { ...existing, ...partial, id, _updatedAt: new Date().toISOString() };
  atomicWriteJSON(docPath(collection, id), doc);
  rebuildIndex(collection);
  return doc;
}

/** GET — read a single document. Returns null if missing. */
function get(collection, id) {
  const p = docPath(collection, id);
  if (!fs.existsSync(p)) return null;
  return readJSON(p);
}

/** GET ALL — read every document in a collection (uses the index file). */
function getAll(collection) {
  const idx = indexPath(collection);
  if (!fs.existsSync(idx)) return rebuildIndex(collection);
  return readJSON(idx);
}

/** DELETE a document. */
function remove(collection, id) {
  const p = docPath(collection, id);
  if (!fs.existsSync(p)) return false;
  fs.unlinkSync(p);
  rebuildIndex(collection);
  return true;
}

/** QUERY — filter documents in a collection with a predicate function. */
function query(collection, predicateFn) {
  return getAll(collection).filter(predicateFn);
}

module.exports = { post, put, get, getAll, patch, remove, query, rebuildIndex };
