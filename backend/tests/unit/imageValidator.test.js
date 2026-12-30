import test from "node:test";
import assert from "node:assert/strict";

import { validateImageFile } from "../../src/utils/imageValidator.js";

test("accepts valid JPEG image signature", () => {
  const file = {
    mimetype: "image/jpeg",
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  };

  assert.deepEqual(validateImageFile(file), {
    valid: true,
    message: null,
  });
});

test("accepts valid PNG image signature", () => {
  const file = {
    mimetype: "image/png",
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  };

  assert.equal(validateImageFile(file).valid, true);
});

test("accepts valid WebP image signature", () => {
  const buffer = Buffer.alloc(12);
  buffer.write("RIFF", 0, "ascii");
  buffer.write("WEBP", 8, "ascii");

  assert.equal(
    validateImageFile({ mimetype: "image/webp", buffer }).valid,
    true,
  );
});

test("rejects missing file", () => {
  assert.equal(validateImageFile(null).valid, false);
});

test("rejects missing buffer", () => {
  assert.equal(validateImageFile({ mimetype: "image/jpeg" }).valid, false);
});

test("rejects non-Buffer image content", () => {
  assert.equal(
    validateImageFile({
      mimetype: "image/jpeg",
      buffer: "not-a-buffer",
    }).valid,
    false,
  );
});

test("rejects unsupported MIME type", () => {
  const file = {
    mimetype: "image/gif",
    buffer: Buffer.from("GIF89a"),
  };

  assert.equal(validateImageFile(file).valid, false);
});

test("rejects incorrect JPEG signature", () => {
  const file = {
    mimetype: "image/jpeg",
    buffer: Buffer.from([0x00, 0x01, 0x02]),
  };

  assert.equal(validateImageFile(file).valid, false);
});

test("rejects truncated PNG signature", () => {
  const file = {
    mimetype: "image/png",
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  };

  assert.equal(validateImageFile(file).valid, false);
});

test("rejects incorrect WebP signature", () => {
  const buffer = Buffer.from("NOTAFAKEFILE");

  assert.equal(
    validateImageFile({ mimetype: "image/webp", buffer }).valid,
    false,
  );
});

test("rejects empty image buffer", () => {
  assert.equal(
    validateImageFile({
      mimetype: "image/jpeg",
      buffer: Buffer.alloc(0),
    }).valid,
    false,
  );
});
