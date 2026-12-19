/* 一年级数学题库：纯逻辑，无 DOM 依赖，可在 Node 中测试。
 * 每道题返回 { kind, text, choices, answer, hint, visual }
 * - choices: 选项字符串数组；answer: 正确选项下标
 * - hint: 答错时给出的引导（不直接报答案）
 * - visual: 可选的可视化数据 { type: "dots"|"tenFrame"|"clock", ... }
 */
((global) => {
  "use strict";

  const rand = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // 生成含正确答案的 4 个互不相同的选项（干扰项在答案附近，避免离谱选项）
  function numberChoices(answer, count, min) {
    const lo = min === undefined ? 0 : min;
    const set = new Set([answer]);
    let guard = 0;
    while (set.size < count && guard < 200) {
      guard += 1;
      const delta = rand(1, 4) * (Math.random() < 0.5 ? -1 : 1);
      const candidate = answer + delta;
      if (candidate >= lo) set.add(candidate);
    }
    while (set.size < count) set.add(lo + set.size + rand(0, 2));
    const choices = shuffle(Array.from(set));
    return { choices: choices.map(String), answer: choices.indexOf(answer) };
  }

  const generators = {
    // 20 以内加法（含进位）
    add() {
      const a = rand(2, 15);
      const b = rand(2, Math.max(2, 20 - a));
      const sum = a + b;
      const picks = numberChoices(sum, 4);
      return {
        kind: "add",
        text: a + " + " + b + " = ?",
        choices: picks.choices,
        answer: picks.answer,
        hint: "把 " + a + " 个圆点和 " + b + " 个圆点合在一起数一数。",
        visual: { type: "dots", a, b, op: "+" },
      };
    },

    // 20 以内减法
    sub() {
      const a = rand(5, 20);
      const b = rand(1, a - 1);
      const diff = a - b;
      const picks = numberChoices(diff, 4);
      return {
        kind: "sub",
        text: a + " − " + b + " = ?",
        choices: picks.choices,
        answer: picks.answer,
        hint: "先摆 " + a + " 个圆点，划掉 " + b + " 个，剩下的数一数。",
        visual: { type: "dots", a, b, op: "-" },
      };
    },

    // 凑十法：a + □ = 10
    ten() {
      const a = rand(1, 9);
      const missing = 10 - a;
      const picks = numberChoices(missing, 4, 1);
      return {
        kind: "ten",
        text: a + " + □ = 10",
        choices: picks.choices,
        answer: picks.answer,
        hint: "十格盘里已经有 " + a + " 个圆点，数数空着的格子还有几个。",
        visual: { type: "tenFrame", filled: a },
      };
    },

    // 填空：a + □ = c（20 以内）
    missing() {
      const a = rand(2, 12);
      const missing = rand(1, Math.max(1, 20 - a));
      const c = a + missing;
      const picks = numberChoices(missing, 4, 1);
      return {
        kind: "missing",
        text: a + " + □ = " + c,
        choices: picks.choices,
        answer: picks.answer,
        hint: "从 " + a + " 开始接着数，数到 " + c + " 一共数了几个？",
        visual: { type: "dots", a, b: missing, op: "+" },
      };
    },

    // 找规律：等差数列填下一个
    pattern() {
      const step = rand(1, 5);
      const down = Math.random() < 0.3;
      const start = down ? rand(step * 4 + 1, 20) : rand(1, 5);
      const terms = [0, 1, 2, 3].map((i) => (down ? start - step * i : start + step * i));
      const next = down ? start - step * 4 : start + step * 4;
      const picks = numberChoices(next, 4);
      return {
        kind: "pattern",
        text: terms.join("、") + "、？",
        choices: picks.choices,
        answer: picks.answer,
        hint: "看看相邻两个数之间" + (down ? "少了" : "多了") + "几，每次都一样吗？",
        visual: null,
      };
    },

    // 比大小：两个算式比较
    compare() {
      const a = rand(2, 10);
      const b = rand(2, 10);
      let c = rand(2, 10);
      let d = rand(2, 10);
      if (Math.random() < 0.25) {
        c = a;
        d = b; // 制造相等的情况
      }
      const left = a + b;
      const right = c + d;
      const symbol = left > right ? "＞" : left < right ? "＜" : "＝";
      const choices = ["＞", "＝", "＜"];
      return {
        kind: "compare",
        text: a + " + " + b + " ○ " + c + " + " + d,
        choices,
        answer: choices.indexOf(symbol),
        hint: "先分别算出两边各是多少，再比一比。左边是 " + left + "，右边呢？",
        visual: null,
      };
    },

    // 认钟表：整点与半点
    clock() {
      const hour = rand(1, 12);
      const minute = Math.random() < 0.5 ? 0 : 30;
      const label = (h, m) => h + ":" + (m === 0 ? "00" : "30");
      const correct = label(hour, minute);
      const set = new Set([correct]);
      let guard = 0;
      while (set.size < 4 && guard < 100) {
        guard += 1;
        const h = ((hour + rand(1, 3) - 1) % 12) + 1;
        const m = Math.random() < 0.5 ? 0 : 30;
        set.add(label(h, m));
      }
      const choices = shuffle(Array.from(set));
      return {
        kind: "clock",
        text: "钟面上是几点？",
        choices,
        answer: choices.indexOf(correct),
        hint: minute === 0
          ? "分针指着 12 是整点，看短短的时针指着几。"
          : "分针指着 6 是半点，时针在两个数之间，读小的那个。",
        visual: { type: "clock", hour, minute },
      };
    },
  };

  const KINDS = Object.keys(generators);

  global.MathQuestions = {
    KINDS,
    make(kind) {
      const gen = generators[kind] || generators.add;
      return gen();
    },
    random() {
      return generators[KINDS[rand(0, KINDS.length - 1)]]();
    },
  };
})(typeof window !== "undefined" ? window : globalThis);