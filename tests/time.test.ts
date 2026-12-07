import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  intervalsOverlap,
  isValidTimeRange,
  isValidTimeString,
  isValidWeight,
  minutesToTime,
  timeToMinutes,
  validateTaskInput,
} from "../src/time.js";

describe("Conversão de horários (src/time.ts)", () => {
  it("converte strings HH:MM válidas em minutos absolutos", () => {
    assert.equal(timeToMinutes("00:00"), 0);
    assert.equal(timeToMinutes("09:30"), 570);
    assert.equal(timeToMinutes("12:00"), 720);
    assert.equal(timeToMinutes("23:59"), 1439);
  });

  it("rejeita strings fora do formato estrito HH:MM", () => {
    const invalidInputs = ["", "9:30", "24:00", "25:10", "09:60", "-01:00", "abc", "12:30:00"];
    for (const value of invalidInputs) {
      assert.equal(isValidTimeString(value), false, `esperava inválido para "${value}"`);
      assert.throws(() => timeToMinutes(value), RangeError);
    }
  });

  it("converte minutos absolutos de volta para HH:MM e rejeita fora do intervalo", () => {
    assert.equal(minutesToTime(0), "00:00");
    assert.equal(minutesToTime(570), "09:30");
    assert.equal(minutesToTime(1439), "23:59");

    assert.throws(() => minutesToTime(-1), RangeError);
    assert.throws(() => minutesToTime(1440), RangeError);
    assert.throws(() => minutesToTime(10.5), RangeError);
    assert.throws(() => minutesToTime(Number.NaN), RangeError);
  });
});

describe("Validação de intervalos, pesos e tarefas (src/time.ts)", () => {
  it("valida corretamente se endTime > startTime", () => {
    assert.equal(isValidTimeRange("09:00", "09:01"), true);
    assert.equal(isValidTimeRange("00:00", "23:59"), true);
    assert.equal(isValidTimeRange("10:00", "10:00"), false);
    assert.equal(isValidTimeRange("11:00", "10:00"), false);
    assert.equal(isValidTimeRange("invalid", "10:00"), false);
  });

  it("valida pesos inteiros entre 1 e 5", () => {
    for (const valid of [1, 2, 3, 4, 5]) {
      assert.equal(isValidWeight(valid), true);
    }
    for (const invalid of [0, 6, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(isValidWeight(invalid), false);
    }
  });

  it("detecta sobreposição corretamente e trata tarefas coladas como compatíveis", () => {
    // Coladas: 10:00-11:00 e 11:00-12:00 NÃO sobrepõem
    assert.equal(
      intervalsOverlap(
        { startTime: "10:00", endTime: "11:00" },
        { startTime: "11:00", endTime: "12:00" }
      ),
      false
    );

    // Sobreposição parcial
    assert.equal(
      intervalsOverlap(
        { startTime: "10:00", endTime: "11:00" },
        { startTime: "10:59", endTime: "12:00" }
      ),
      true
    );

    // Um intervalo contido no outro
    assert.equal(
      intervalsOverlap(
        { startTime: "08:00", endTime: "18:00" },
        { startTime: "10:00", endTime: "11:00" }
      ),
      true
    );

    // Disjuntos com folga
    assert.equal(
      intervalsOverlap(
        { startTime: "08:00", endTime: "09:00" },
        { startTime: "10:00", endTime: "11:00" }
      ),
      false
    );
  });

  it("valida entrada completa de tarefa retornando erros descritivos", () => {
    const valid = validateTaskInput({
      title: "Revisar DP",
      startTime: "09:00",
      endTime: "10:30",
      weight: 5,
    });
    assert.equal(valid.valid, true);
    assert.deepEqual(valid.errors, []);

    const invalid = validateTaskInput({
      title: "   ",
      startTime: "12:00",
      endTime: "11:00",
      weight: 6,
    });
    assert.equal(invalid.valid, false);
    assert.equal(invalid.errors.length, 3);
  });
});
