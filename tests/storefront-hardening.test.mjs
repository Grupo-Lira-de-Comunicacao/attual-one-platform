import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  AGE_GATE_COOKIE_NAME,
  AGE_GATE_MAX_AGE_SECONDS,
  buildAgeGateCookieValue,
  hasAgeGateCookie,
} from "../lib/age-gate.ts";
import {
  BRAZIL_HOLIDAYS_2027,
  evaluateWeeklyPromotionPrice,
} from "../lib/storefront-promotions.ts";

test("P0: logos oficiais em public/brands possuem assinatura binaria valida (nunca 52 bytes)", () => {
  const brandsDir = path.resolve(process.cwd(), "public/brands");

  const jpg = fs.readFileSync(path.join(brandsDir, "padaria-conquista-logo.jpg"));
  assert.ok(jpg.length > 10_000, `JPEG esperado > 10KB, encontrado ${jpg.length} bytes`);
  assert.equal(jpg[0], 0xff);
  assert.equal(jpg[1], 0xd8);

  const pngFiles = [
    "padaria-conquista-logo.png",
    "bar-point-centro-logo.png",
    "mirandas-burguer-logo.png",
  ];
  for (const name of pngFiles) {
    const png = fs.readFileSync(path.join(brandsDir, name));
    assert.ok(png.length > 10_000, `${name} esperado > 10KB, encontrado ${png.length} bytes`);
    assert.deepEqual(Array.from(png.subarray(0, 4)), [0x89, 0x50, 0x4e, 0x47]);
  }
});

test("P0: proxy.ts protege /brands/ e extensoes de imagem contra rewrite para /loja", () => {
  const proxySrc = fs.readFileSync(path.resolve(process.cwd(), "proxy.ts"), "utf8");
  assert.match(proxySrc, /matcher:\s*\[/);
  assert.match(proxySrc, /brands\//);
  assert.match(proxySrc, /videos\//);
  assert.match(proxySrc, /jpg\|jpeg\|webp\|svg/);
});

test("P1: gate 18+ usa cookie de 30 dias consistente com localStorage", () => {
  assert.equal(AGE_GATE_COOKIE_NAME, "attual_age_18");
  assert.equal(AGE_GATE_MAX_AGE_SECONDS, 60 * 60 * 24 * 30);
  assert.equal(hasAgeGateCookie("foo=1; attual_age_18=1; bar=2"), true);
  assert.equal(hasAgeGateCookie("foo=1; attual_age_18=0"), false);

  const httpsCookie = buildAgeGateCookieValue(true);
  assert.match(httpsCookie, /Max-Age=2592000/);
  assert.match(httpsCookie, /; Secure$/);

  const httpCookie = buildAgeGateCookieValue(false);
  assert.doesNotMatch(httpCookie, /; Secure/);
});

test("P1: promocao semanal de pizzas protege feriados nacionais de 2026 e 2027", () => {
  const profile = {
    weekly_promotion: {
      price_cents: 2990,
      weekdays: [1, 2, 3, 4], // Seg a Qui
      eligible_skus: ["PIZ-CAL-G", "PIZ-MUS-G"],
      // Configuracao historica de 2026 mantida no Supabase
      excluded_dates: ["2026-09-07", "2026-10-12", "2026-12-25"],
    },
  };

  // Quarta-feira normal em 2027 -> promocao ATIVA (R$ 29,90)
  const normalWed2027 = new Date("2027-03-10T18:00:00Z");
  assert.equal(
    evaluateWeeklyPromotionPrice(profile, "PIZ-CAL-G", "America/Sao_Paulo", normalWed2027),
    29.9
  );

  // Sexta-feira em 2027 -> fora da janela Seg-Qui
  const fri2027 = new Date("2027-03-12T18:00:00Z");
  assert.equal(
    evaluateWeeklyPromotionPrice(profile, "PIZ-CAL-G", "America/Sao_Paulo", fri2027),
    undefined
  );

  // Tiradentes 2027 (Quarta-feira, 21/04/2027) -> excluido automaticamente!
  assert.ok(BRAZIL_HOLIDAYS_2027.includes("2027-04-21"));
  const tiradentes2027 = new Date("2027-04-21T18:00:00Z");
  assert.equal(
    evaluateWeeklyPromotionPrice(profile, "PIZ-CAL-G", "America/Sao_Paulo", tiradentes2027),
    undefined
  );

  // Corpus Christi 2027 (Quinta-feira, 27/05/2027) -> excluido automaticamente!
  const corpusChristi2027 = new Date("2027-05-27T18:00:00Z");
  assert.equal(
    evaluateWeeklyPromotionPrice(profile, "PIZ-MUS-G", "America/Sao_Paulo", corpusChristi2027),
    undefined
  );

  // SKU nao elegivel -> nunca recebe promocao
  assert.equal(
    evaluateWeeklyPromotionPrice(profile, "BEB-COCA-2L", "America/Sao_Paulo", normalWed2027),
    undefined
  );
});
