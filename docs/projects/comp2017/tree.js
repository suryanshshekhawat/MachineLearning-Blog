(function (g) {
  "use strict";

  g.COURSE.TREE = {
    sandbox: "x0",
    parts: [
      {
        title: "Part I: C and Memory",
        chunks: [
          { title: "Unix and the shell", lessons: ["u1", "u2", "u3", "u4", "u5", "u6", "u7"] },
          { title: "C basics", lessons: ["c1", "c2", "c3", "c4", "c5"] },
          { title: "Memory", lessons: ["m1", "m2", "m3", "m4", "m5", "m6"] },
          { title: "Larger programs", lessons: ["l1", "l2", "l3", "l4"] },
          { title: "Signals and low-level I/O", lessons: ["s1", "s2"] },
        ],
      },
      {
        title: "Part II: Systems Programming",
        chunks: [
          { title: "Processes", lessons: ["p1", "p2", "p3", "p4", "p5"] },
          { title: "Inter-process communication", lessons: ["i1", "i2", "i3", "i4"] },
          { title: "Threads", lessons: ["t1", "t2", "t3", "t4", "t5"] },
          { title: "Parallel performance", lessons: ["f1", "f2"] },
        ],
      },
    ],
  };
})(typeof window !== "undefined" ? window : globalThis);
