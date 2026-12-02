/**
 * listed-files.mjs
 *
 * Reads for scanners that walk a source tree.
 *
 * A scanner lists a directory and then stats or reads each entry. Another
 * process can remove an entry between those two calls: an editor's swap file,
 * a build's temporary output, a test's scratch file. The entry was there when
 * it was listed and is gone when it is read, so the read fails with ENOENT.
 * That is how check-mastery-write-authority.mjs crashed while
 * auditor-mutation.test.mjs was planting and removing probe files beside it.
 *
 * A file that no longer exists has no content to scan, so that one error is
 * skipped. Nothing else is. EACCES, EISDIR, EMFILE, EIO and the rest mean the
 * scanner could not look at something that IS there, and a gate that could
 * not look must not pass, so they are thrown. A dangling symlink reads the
 * same way as a removed file (ENOENT, nothing behind it) and is skipped too.
 *
 * Use these only for paths that came out of a directory listing. A path named
 * by configuration (a scan root, a manifest, a file a table points at) must
 * keep failing when it is missing: that absence is a finding, not a race.
 *
 * Lives in scripts/ci/ because that directory is present wherever a CI
 * scanner runs (the service images and the sparse checkouts copy it), and
 * the scanners in scripts/ always run from a full checkout.
 */
import fs from "node:fs";

/** The one benign error: the path was listed a moment ago and is gone now. */
export function isVanished(err) {
  return err?.code === "ENOENT";
}

/**
 * Contents of a file a directory listing produced, or null when the file was
 * removed between the listing and this read. Every other error is thrown.
 */
export function readListedFile(file, encoding = "utf8") {
  try {
    return fs.readFileSync(file, encoding);
  } catch (err) {
    if (isVanished(err)) return null;
    throw err;
  }
}

/**
 * fs.Stats of a path a directory listing produced, or null when the path was
 * removed between the listing and this call. Every other error is thrown.
 */
export function statListed(file) {
  try {
    return fs.statSync(file);
  } catch (err) {
    if (isVanished(err)) return null;
    throw err;
  }
}

/**
 * Entries of a directory a listing produced (same `options` as
 * fs.readdirSync), or an empty list when the directory was removed between
 * the listing and this call. Every other error is thrown.
 *
 * Not for a scan root: a root that is missing is a misconfigured gate, and
 * the caller's own existence check (or its crash) has to keep saying so.
 */
export function readListedDir(dir, options) {
  try {
    return fs.readdirSync(dir, options);
  } catch (err) {
    if (isVanished(err)) return [];
    throw err;
  }
}
