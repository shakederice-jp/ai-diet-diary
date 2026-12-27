import assert from "node:assert/strict";
import test from "node:test";
import {
  diarySnsPostText,
  diarySnsXOverLimit,
  parseFavoriteSns,
  snsShareUrl,
} from "./favorite-sns";

test("post text is only the diary line and the memolever link", () => {
  const text = diarySnsPostText("  今日は歩けた  ", "https://finance-tower.com/diet");
  assert.equal(text, "今日は歩けた\nhttps://finance-tower.com/diet");
  assert.equal(text.includes("AI"), false);
  assert.equal(text.includes("kg"), false);
});

test("X length is checked without shortening the diary", () => {
  const short = "歩けた";
  const long = "あ".repeat(200);
  assert.equal(diarySnsXOverLimit(short, "https://finance-tower.com/diet"), false);
  assert.equal(diarySnsXOverLimit(long, "https://finance-tower.com/diet"), true);
  assert.equal(diarySnsPostText(long).startsWith(long), true);
});

test("share urls open the official compose pages", () => {
  const text = "今日は歩けた\nhttps://finance-tower.com/diet";
  assert.equal(
    snsShareUrl("x", text),
    `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
  );
  assert.equal(
    snsShareUrl("line", text),
    `https://line.me/R/share?text=${encodeURIComponent(text)}`,
  );
  assert.equal(
    snsShareUrl("facebook", text),
    `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent("https://finance-tower.com/diet")}`,
  );
});

test("unknown stored values count as unregistered", () => {
  assert.equal(parseFavoriteSns(null), "none");
  assert.equal(parseFavoriteSns("instagram"), "none");
  assert.equal(parseFavoriteSns("x"), "x");
  assert.equal(parseFavoriteSns("none"), "none");
});
