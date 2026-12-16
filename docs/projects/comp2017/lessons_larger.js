(function (g) {
  "use strict";
  const { P, H, CODE, NOTE, WARN, LIST, HTML, TABLE, QUIZ, STEP, DIAGRAM, add } = g.COURSE;

  const T = (s, ...v) => String.raw(s, ...v).replace(/^\n/, "");
  const M = (s, ...v) => T(s, ...v).replace(/^~/gm, "\t");

  // Build the given sources in dir inside a throwaway clone and run them. `pipe` is an optional shell prefix such as "echo 5 | ".
  const B = (w, dir, srcs, pipe, tail) => w.sh(`cd ${dir} && gcc -o chk_bin ${srcs} && ${pipe || ""}./chk_bin${tail || ""}`);

  /* ======================================================================== l1 */
  add({
    id: "l1", slug: "headers", title: "Header files, extern and static", ref: "Tutorial 5, Assignment 2, Lecture 6",
    brief: [
      P(`A real C program is split over several <code>.c</code> files. Each <code>.c</code> file, together with everything it <code>#include</code>s, is one <b>translation unit</b>, and the compiler sees one unit at a time. So when <code>main.c</code> calls a function that lives in <code>util.c</code>, <code>main.c</code> needs a <b>declaration</b> (the name and type) and <code>util.c</code> holds the one <b>definition</b> (the body, or the storage for a variable).`),
      P(`A <b>header file</b> carries the declarations: function prototypes, <code>extern</code> variables, structs, typedefs. Every file that needs them includes the header. Two tools keep this tidy. <b>Header guards</b> stop a header being pasted twice into one unit. <code>static</code> makes a name private to its own file.`),
      DIAGRAM("header-guards"),
      CODE(`
#ifndef MATHUTIL_H
#define MATHUTIL_H

int add(int a, int b);     /* declaration only */
extern int calls;          /* declared here, defined in one .c file */

#endif
`, "c"),
    ],
    missions: [
      {
        id: "guards", title: "Add header guards",
        text: `In <code>guards/</code>, <code>main.c</code> includes <code>shapes.h</code> twice (once directly, once through <code>geometry.h</code>), so <code>struct point</code> is defined twice. Add header guards to <code>shapes.h</code> so the program builds and prints <code>distance 7</code>.`,
        files: {
          "guards/shapes.h": T`
struct point {
    int x;
    int y;
};
`,
          "guards/geometry.h": T`
#include "shapes.h"

int manhattan(struct point a, struct point b);
`,
          "guards/geometry.c": T`
#include "geometry.h"

static int abs_int(int v) {
    return v < 0 ? -v : v;
}

int manhattan(struct point a, struct point b) {
    return abs_int(a.x - b.x) + abs_int(a.y - b.y);
}
`,
          "guards/main.c": T`
#include <stdio.h>
#include "shapes.h"
#include "geometry.h"

int main(void) {
    struct point a = {1, 2};
    struct point b = {4, 6};
    printf("distance %d\n", manhattan(a, b));
    return 0;
}
`,
        },
        hint: `Wrap the whole contents of <code>shapes.h</code> in <code>#ifndef NAME</code>, <code>#define NAME</code> and <code>#endif</code>. Build with <code>gcc -o main main.c geometry.c</code>.`,
        check: (sh, w) => {
          const h = w.read("guards/shapes.h") || "";
          if (!/#ifndef\s+\w+[\s\S]*#define\s+\w+[\s\S]*#endif/.test(h)) return false;
          const r = B(w, "guards", "main.c geometry.c");
          return r.status === 0 && r.out === "distance 7\n";
        },
        solution: {
          files: {
            "guards/shapes.h": T`
#ifndef SHAPES_H
#define SHAPES_H

struct point {
    int x;
    int y;
};

#endif
`,
          },
          cmds: ["cd guards", "gcc -o main main.c geometry.c", "./main"],
        },
      },
      {
        id: "split", title: "Split a program into .h and .c",
        text: `In <code>split/</code>, <code>main.c</code> already includes <code>mathutil.h</code> and calls <code>add</code>, <code>square</code> and <code>clamp</code>. Write <code>mathutil.h</code> (guarded prototypes only) and <code>mathutil.c</code> (the definitions) so that it prints <code>5</code>, <code>49</code>, <code>10</code>.`,
        files: {
          "split/main.c": T`
#include <stdio.h>
#include "mathutil.h"

int main(void) {
    printf("%d\n", add(2, 3));
    printf("%d\n", square(7));
    printf("%d\n", clamp(15, 0, 10));
    return 0;
}
`,
        },
        hint: `<code>clamp(v, lo, hi)</code> returns <code>lo</code> if <code>v</code> is below it, <code>hi</code> if above it, otherwise <code>v</code>. The header must contain no function bodies.`,
        check: (sh, w) => {
          const h = w.read("split/mathutil.h");
          const c = w.read("split/mathutil.c");
          if (h === null || c === null) return false;
          if (!/#ifndef\s+\w+[\s\S]*#define[\s\S]*#endif/.test(h) || /[{}]/.test(h)) return false;
          if (!/#include\s+"mathutil\.h"/.test(c)) return false;
          const r = B(w, "split", "main.c mathutil.c");
          return r.status === 0 && r.out === "5\n49\n10\n";
        },
        solution: {
          files: {
            "split/mathutil.h": T`
#ifndef MATHUTIL_H
#define MATHUTIL_H

int add(int a, int b);
int square(int x);
int clamp(int v, int lo, int hi);

#endif
`,
            "split/mathutil.c": T`
#include "mathutil.h"

int add(int a, int b) {
    return a + b;
}

int square(int x) {
    return x * x;
}

int clamp(int v, int lo, int hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
}
`,
          },
          cmds: ["cd split", "gcc -o main main.c mathutil.c", "./main"],
        },
      },
      {
        id: "extern", title: "Share a global with extern",
        text: `In <code>ext/</code>, <code>counter.c</code> defines the global <code>hits</code>, and <code>main.c</code> uses it but the build fails. Declare it in <code>main.c</code> without defining it a second time, so the program prints <code>hits = 3</code>.`,
        files: {
          "ext/counter.c": T`
int hits = 0;

void hit(void) {
    hits++;
}
`,
          "ext/main.c": T`
#include <stdio.h>

void hit(void);

int main(void) {
    hit();
    hit();
    hit();
    printf("hits = %d\n", hits);
    return 0;
}
`,
        },
        hint: `A declaration that reserves no memory starts with the keyword <code>extern</code>.`,
        check: (sh, w) => {
          const m = w.read("ext/main.c") || "";
          const h = w.read("ext/counter.h") || "";
          if (!/extern\s+int\s+hits\s*;/.test(m + h)) return false;
          const r = B(w, "ext", "main.c counter.c");
          return r.status === 0 && r.out === "hits = 3\n";
        },
        solution: {
          files: {
            "ext/main.c": T`
#include <stdio.h>

extern int hits;
void hit(void);

int main(void) {
    hit();
    hit();
    hit();
    printf("hits = %d\n", hits);
    return 0;
}
`,
          },
          cmds: ["cd ext", "gcc -o main main.c counter.c", "./main"],
        },
      },
      {
        id: "multi", title: "Fix a multiple definition",
        text: `In <code>multi/</code>, the header <code>config.h</code> defines <code>verbose</code>, and two <code>.c</code> files include it. The linker reports <code>multiple definition</code>. Fix it so the program prints a line from <code>main</code> and a line from <code>a.c</code>.`,
        files: {
          "multi/config.h": T`
int verbose = 1;
`,
          "multi/a.c": T`
#include <stdio.h>
#include "config.h"

void show_a(void) {
    if (verbose) printf("a: verbose is on\n");
}
`,
          "multi/main.c": T`
#include <stdio.h>
#include "config.h"

void show_a(void);

int main(void) {
    if (verbose) printf("main: verbose is on\n");
    show_a();
    return 0;
}
`,
        },
        hint: `A header should only declare. Put <code>extern int verbose;</code> in the header and the real definition in exactly one <code>.c</code> file.`,
        check: (sh, w) => {
          const h = w.read("multi/config.h") || "";
          if (!/extern\s+int\s+verbose\s*;/.test(h) || /=/.test(h)) return false;
          const r = B(w, "multi", "main.c a.c");
          return r.status === 0 && r.out === "main: verbose is on\na: verbose is on\n";
        },
        solution: {
          files: {
            "multi/config.h": T`
#ifndef CONFIG_H
#define CONFIG_H

extern int verbose;

#endif
`,
            "multi/main.c": T`
#include <stdio.h>
#include "config.h"

int verbose = 1;

void show_a(void);

int main(void) {
    if (verbose) printf("main: verbose is on\n");
    show_a();
    return 0;
}
`,
          },
          cmds: ["cd multi", "gcc -o main main.c a.c", "./main"],
        },
      },
      {
        id: "staticfn", title: "Static hides a function",
        text: `In <code>stat/</code>, <code>util.c</code> marks <code>scale</code> as <code>static</code>, so <code>main.c</code> cannot link to it (<code>undefined reference</code>). Make <code>scale</code> visible to other files but keep <code>bump</code> private. The program should print <code>42</code>.`,
        files: {
          "stat/util.h": T`
#ifndef UTIL_H
#define UTIL_H

int scale(int x);

#endif
`,
          "stat/util.c": T`
#include "util.h"

static int audit_count = 0;

static int bump(void) {
    return ++audit_count;
}

static int scale(int x) {
    bump();
    return x * 3;
}
`,
          "stat/main.c": T`
#include <stdio.h>
#include "util.h"

int main(void) {
    printf("%d\n", scale(14));
    return 0;
}
`,
        },
        hint: `Only remove <code>static</code> from the one function other files must call.`,
        check: (sh, w) => {
          const u = w.read("stat/util.c") || "";
          if (/static\s+int\s+scale/.test(u) || !/static\s+int\s+bump/.test(u) || !/static\s+int\s+audit_count/.test(u)) return false;
          const r = B(w, "stat", "main.c util.c");
          return r.status === 0 && r.out === "42\n";
        },
        solution: {
          files: {
            "stat/util.c": T`
#include "util.h"

static int audit_count = 0;

static int bump(void) {
    return ++audit_count;
}

int scale(int x) {
    bump();
    return x * 3;
}
`,
          },
          cmds: ["cd stat", "gcc -o main main.c util.c", "./main"],
        },
      },
      {
        id: "staticlocal", title: "A static local keeps its value",
        text: `In <code>ids/</code>, <code>next_id()</code> should return 1, then 2, then 3 on successive calls, but it always returns 1. Fix it with <code>static</code> storage.`,
        files: {
          "ids/ids.c": T`
#include <stdio.h>

int next_id(void) {
    int id = 0;
    id++;
    return id;
}

int main(void) {
    printf("%d\n", next_id());
    printf("%d\n", next_id());
    printf("%d\n", next_id());
    return 0;
}
`,
        },
        hint: `A <code>static</code> local lives for the whole run and is initialised once.`,
        check: (sh, w) => {
          const src = w.read("ids/ids.c") || "";
          if (!/static\s+int\s+\w+/.test(src)) return false;
          const r = w.run("ids/ids.c");
          return r.status === 0 && r.out === "1\n2\n3\n";
        },
        solution: {
          files: {
            "ids/ids.c": T`
#include <stdio.h>

int next_id(void) {
    static int id = 0;
    id++;
    return id;
}

int main(void) {
    printf("%d\n", next_id());
    printf("%d\n", next_id());
    printf("%d\n", next_id());
    return 0;
}
`,
          },
          cmds: ["cd ids", "gcc -o ids ids.c", "./ids"],
        },
      },
    ],
    notes: [
      H("Why we split programs"),
      P(`Putting everything in one file does not scale. Splitting a program into several <code>.c</code> files lets you reuse code, compile only what changed, and give each file one job. The cost is that the compiler looks at one <b>translation unit</b> at a time (a <code>.c</code> file after the preprocessor has pasted in its includes), so each file must be told about the things it uses from elsewhere.`),
      H("Including headers"),
      CODE(`
#include <stdio.h>        /* system header, found in the standard include directories */
#include "util.h"         /* your own header, searched for next to the current file first */
`, "c"),
      P(`The notes also show including a <code>.c</code> file directly, <code>#include "file_name.c"</code>. It works, but it pastes the whole function definition into the including file. If you then also compile <code>file_1.c</code> on its own and link it, the function is defined twice. That is why you should include headers, never <code>.c</code> files. Also take care of cycles: if <code>file_1</code> includes <code>file_2</code> and <code>file_2</code> includes <code>file_1</code>, the preprocessor would loop. Header guards (below) cut that loop.`),
      H("Good practice: signatures in a header"),
      P(`When a function is used in more than one file, write its signature (prototype) in a header file such as <code>util.h</code>. Include the header in <code>util.c</code> (so the compiler checks the definition matches) and in every file that calls the function. The header may be included in many files, because a declaration can be repeated.`),
      H("Declaration versus definition"),
      TABLE(["", "What it does", "How many times"], [
        ["Declaration", "Introduces a name to the compiler: its type, but no storage and no body", "As many as you like (as long as they agree)"],
        ["Definition", "Declares the name and also allocates memory (a variable) or provides the body (a function)", "Exactly once in the whole program"],
      ]),
      CODE(`
int x = 5;     /* declaration and definition */
int x = 10;    /* error: redefinition of 'x' */

int a;         /* file scope: a tentative definition */
int a;         /* allowed in one file, still just one variable */
`, "c"),
      NOTE(`<b>Correction:</b> the notes say "anything can be defined multiple times, but only declared once". It is the other way round: a name can be <b>declared</b> many times, but it can be <b>defined</b> only once. That is exactly why prototypes and <code>extern</code> declarations can live in headers while definitions live in one <code>.c</code> file. Also note that modern gcc (version 10 and later) treats two files that both say <code>int a;</code> at file scope as two definitions, and the linker reports <code>multiple definition of 'a'</code>.`),
      H("The extern keyword"),
      P(`<code>extern int a;</code> is a declaration only. It tells the compiler: "a variable called <code>a</code>, of type <code>int</code>, exists, and you will find its definition outside this scope". No memory is reserved by it. The compiler believes you. If nobody ever defines <code>a</code> and something uses it, it is the <b>linker</b> that complains, with <code>undefined reference to 'a'</code>.`),
      CODE(`
/* source1.c */
int GLOBAL_VAL = 0;           /* the one definition: reserves the memory */

/* source2.c */
extern int GLOBAL_VAL;        /* declaration: refers to the variable in source1.c */
`, "c"),
      P(`The notes' small example puts the <code>extern</code> inside <code>main</code>:`),
      CODE(`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    extern int a;
    {
        int a = 3;
    }
    return 0;
}
`, "c"),
      NOTE(`<b>Correction:</b> this compiles and links without error only because the outer <code>a</code> is never used. The <code>int a = 3;</code> in the inner block is a completely different local variable that merely shares the name. The notes say <code>extern</code> "doesn't reserve any memory until we assign the variable a value". More exactly, <code>extern</code> never reserves memory. The memory is reserved by the single definition (<code>int a;</code> or <code>int a = 5;</code> at file scope) in some <code>.c</code> file.`),
      H("Linkage and static"),
      P(`Linkage decides whether a name at file scope can be seen from other translation units.`),
      LIST([
        `<b>External linkage</b>: other files can refer to the name. This is the default for functions and global variables. A variable is made visible to another file with an <code>extern</code> declaration there, and a function with a prototype.`,
        `<b>Internal linkage</b>: the name belongs to its own translation unit only. Declaring a function or global variable <code>static</code> gives it internal linkage. Two files can then each have their own <code>static int count;</code> with no clash.`,
      ]),
      P(`Good practice from the notes: declare every function and variable <code>static</code> unless it needs to be accessible from another translation unit. The public surface of a module is then exactly what its header declares.`),
      NOTE(`<b>Correction:</b> the notes describe internal linkage as "defined in the current translation unit" and external linkage as "defined in another translation unit". That mixes up the ideas. Linkage is about who can <i>see</i> a name, not where it is defined. A non-static global defined in <code>source1.c</code> has external linkage even though it is defined in that very file.`),
      P(`<code>static</code> has a second meaning inside a function: a <b>static local variable</b> keeps its value between calls and is initialised once. It still has block scope, so only that function can name it.`),
      CODE(`
int next_id(void) {
    static int id = 0;     /* one copy for the whole run, initialised once */
    return ++id;
}
`, "c"),
      H("Header guards"),
      CODE(`
#ifndef SOME_HEADER_H
#define SOME_HEADER_H

/* contents of the header go here */

#endif // SOME_HEADER_H
`, "c"),
      P(`The first time a unit includes the header, <code>SOME_HEADER_H</code> is not defined, so the preprocessor keeps the contents and defines the macro. Any later include of the same header in the same translation unit finds the macro already defined and skips everything between <code>#ifndef</code> and <code>#endif</code>. Without guards, a struct or typedef would be defined twice, which is an error. Guards also break cycles where a header includes another that includes the first. The macro name is a convention, usually the file name in capitals.`),
      NOTE(`Guards work per translation unit. If two <code>.c</code> files include the same header, each one still gets its own copy of the declarations. That is fine, because a header should contain only declarations (prototypes, <code>extern</code> variables, struct definitions, typedefs and macros), never variable definitions or function bodies.`),
      H("What belongs in a header"),
      TABLE(["Put in the header", "Keep in the .c file"], [
        ["Function prototypes", "Function bodies"],
        ["<code>extern</code> variable declarations", "The one definition of each global"],
        ["Struct definitions, enums, typedefs", "<code>static</code> helpers and private globals"],
        ["Macros and constants", "Everything private to the module"],
      ]),
      QUIZ("l1q1", "Two <code>.c</code> files include <code>config.h</code>, which contains <code>int verbose = 1;</code>. What happens at link time?", ["Nothing, header guards prevent it", "multiple definition of 'verbose'", "undefined reference to 'verbose'", "The second file silently gets its own private copy"], 1, "Header guards only protect against including the header twice into the same translation unit. Each .c file still gets its own copy of the text, so two object files each define verbose and the linker reports multiple definition. Declare it extern in the header and define it in one .c file."),
      QUIZ("l1q2", "A function in <code>util.c</code> is declared <code>static</code>. What happens if <code>main.c</code> calls it through a prototype?", ["It works, static only affects speed", "Compile error in main.c", "Link error: undefined reference", "It works but prints a warning"], 2, "static gives the function internal linkage, so util.o does not export its name. main.c compiles fine because the prototype satisfies the compiler, then the linker cannot find the symbol."),
    ],
  });

  /* ======================================================================== l2 */
  add({
    id: "l2", slug: "linking", title: "The compiler pipeline and linking", ref: "Lecture 6, Tutorial 8",
    brief: [
      P(`<code>gcc</code> is a driver that runs several programs in order. The <b>preprocessor</b> pastes in <code>#include</code> files and expands macros. The <b>compiler</b> turns the result into assembly and then into machine code in an <b>object file</b> (<code>.o</code>). The <b>linker</b> joins object files, and the libraries they use, into one executable, matching each use of a function to its definition.`),
      P(`You can stop gcc after any stage: <code>-E</code> stops after preprocessing, <code>-S</code> after generating assembly text, <code>-c</code> after producing an object file. Most build errors fall into two families. Compile errors come from one file. Link errors (<code>undefined reference</code>, <code>multiple definition</code>) appear only when the pieces are joined.`),
      DIAGRAM("compile-pipeline"),
      CODE(`
$ gcc -E main.c         preprocess only
$ gcc -S main.c         write main.s (assembly text)
$ gcc -c main.c         write main.o (object file)
$ gcc main.o util.o -o prog    link
`, "sh"),
    ],
    missions: [
      {
        id: "pre", title: "Look at preprocessor output",
        text: `In <code>pre/</code>, run the preprocessor on <code>main.c</code> and save the result as <code>main.i</code>. Open it: the macros are gone and the <code>printf</code> argument is spelled out.`,
        files: {
          "pre/main.c": T`
#include <stdio.h>
#define LIMIT 3
#define SQUARE(x) ((x) * (x))

int main(void) {
    printf("%d\n", SQUARE(LIMIT));
    return 0;
}
`,
        },
        hint: `<code>gcc -E main.c -o main.i</code>`,
        check: (sh, w) => {
          const t = w.read("pre/main.i");
          return t !== null && t.includes("((3) * (3))") && !t.includes("#define");
        },
        solution: { cmds: ["cd pre", "gcc -E main.c -o main.i"] },
      },
      {
        id: "asm", title: "Generate assembly",
        text: `In <code>asm/</code>, ask gcc for the assembly of <code>add.c</code>. It should create <code>add.s</code> and stop (no object file, no program).`,
        files: {
          "asm/add.c": T`
int add(int a, int b) {
    return a + b;
}
`,
        },
        hint: `Capital S. The notes' <code>gcc -s</code> is a typo.`,
        check: (sh, w) => {
          const t = w.read("asm/add.s");
          return t !== null && /add/.test(t) && !w.exists("asm/add.o") && !w.exists("asm/a.out");
        },
        solution: { cmds: ["cd asm", "gcc -S add.c"] },
      },
      {
        id: "objects", title: "Compile separately, then link",
        text: `In <code>build/</code>, compile <code>util.c</code> and <code>main.c</code> into object files (<code>-c</code>), then link <code>main.o</code> and <code>util.o</code> into a program called <code>prog</code>. Running it prints <code>total 12</code>.`,
        files: {
          "build/util.h": T`
#ifndef UTIL_H
#define UTIL_H

int total(int a, int b);

#endif
`,
          "build/util.c": T`
#include "util.h"

int total(int a, int b) {
    return a + b;
}
`,
          "build/main.c": T`
#include <stdio.h>
#include "util.h"

int main(void) {
    printf("total %d\n", total(5, 7));
    return 0;
}
`,
        },
        hint: `Three commands: <code>gcc -c util.c</code>, <code>gcc -c main.c</code>, <code>gcc main.o util.o -o prog</code>.`,
        check: (sh, w) => w.exists("build/main.o") && w.exists("build/util.o") && w.exists("build/prog") && w.sh("cd build && ./prog").out === "total 12\n",
        solution: { cmds: ["cd build", "gcc -c util.c", "gcc -c main.c", "gcc main.o util.o -o prog", "./prog"] },
      },
      {
        id: "undef", title: "Fix an undefined reference",
        text: `In <code>undef/</code> the program compiles but will not link: <code>undefined reference to 'area'</code>. The header promises <code>area</code> but no file defines it. Write it so the program prints <code>area 42</code> and <code>perimeter 26</code>.`,
        files: {
          "undef/shapes.h": T`
#ifndef SHAPES_H
#define SHAPES_H

int area(int w, int h);
int perimeter(int w, int h);

#endif
`,
          "undef/shapes.c": T`
#include "shapes.h"

int perimeter(int w, int h) {
    return 2 * (w + h);
}
`,
          "undef/main.c": T`
#include <stdio.h>
#include "shapes.h"

int main(void) {
    printf("area %d\n", area(6, 7));
    printf("perimeter %d\n", perimeter(6, 7));
    return 0;
}
`,
        },
        hint: `Build with <code>gcc -o prog main.c shapes.c</code> and read the linker message.`,
        check: (sh, w) => {
          const r = B(w, "undef", "main.c shapes.c");
          return r.status === 0 && r.out === "area 42\nperimeter 26\n";
        },
        solution: {
          files: {
            "undef/shapes.c": T`
#include "shapes.h"

int area(int w, int h) {
    return w * h;
}

int perimeter(int w, int h) {
    return 2 * (w + h);
}
`,
          },
          cmds: ["cd undef", "gcc -o prog main.c shapes.c", "./prog"],
        },
      },
      {
        id: "dup", title: "Fix a multiple definition",
        text: `In <code>dup/</code> both <code>log.c</code> and <code>extra.c</code> define <code>log_msg</code>. Remove the duplicate from <code>extra.c</code> (keep its prototype and <code>extra_work</code>) so the program prints <code>log: start</code> then <code>log: working</code>.`,
        files: {
          "dup/log.c": T`
#include <stdio.h>

void log_msg(const char *msg) {
    printf("log: %s\n", msg);
}
`,
          "dup/extra.c": T`
#include <stdio.h>

void log_msg(const char *msg);

void log_msg(const char *msg) {
    printf("EXTRA %s\n", msg);
}

void extra_work(void) {
    log_msg("working");
}
`,
          "dup/main.c": T`
void log_msg(const char *msg);
void extra_work(void);

int main(void) {
    log_msg("start");
    extra_work();
    return 0;
}
`,
        },
        hint: `A function may be declared in many files but defined in only one.`,
        check: (sh, w) => {
          const r = B(w, "dup", "main.c log.c extra.c");
          return r.status === 0 && r.out === "log: start\nlog: working\n";
        },
        solution: {
          files: {
            "dup/extra.c": T`
void log_msg(const char *msg);

void extra_work(void) {
    log_msg("working");
}
`,
          },
          cmds: ["cd dup", "gcc -o prog main.c log.c extra.c", "./prog"],
        },
      },
      {
        id: "dflag", title: "Switch debug output on with -D",
        text: `In <code>dbg/</code>, <code>main.c</code> prints debug lines only when <code>DEBUG</code> is defined. Build two programs from the same source: <code>debug</code> (compiled with <code>-DDEBUG</code>) and <code>quiet</code> (no flag). Run both.`,
        files: {
          "dbg/main.c": T`
#include <stdio.h>

int main(void) {
    int total = 0;
    for (int i = 1; i <= 3; i++) {
#ifdef DEBUG
        printf("debug: adding %d\n", i);
#endif
        total += i;
    }
    printf("total %d\n", total);
    return 0;
}
`,
        },
        hint: `<code>gcc -DDEBUG -o debug main.c</code> and <code>gcc -o quiet main.c</code>`,
        check: (sh, w) => {
          const d = w.exists("dbg/debug") ? w.sh("cd dbg && ./debug").out : "";
          const q = w.exists("dbg/quiet") ? w.sh("cd dbg && ./quiet").out : "";
          return d === "debug: adding 1\ndebug: adding 2\ndebug: adding 3\ntotal 6\n" && q === "total 6\n";
        },
        solution: { cmds: ["cd dbg", "gcc -DDEBUG -o debug main.c", "gcc -o quiet main.c", "./debug", "./quiet"] },
      },
    ],
    notes: [
      H("The C compiler pipeline"),
      P(`Turning <code>.c</code> files into a program takes three jobs, run in order by <code>gcc</code>:`),
      LIST([
        `<b>1. Preprocessor</b>: processes the lines starting with <code>#</code>. It pastes in header files, expands macros and keeps or drops code under <code>#ifdef</code> and friends. The output is still C text.`,
        `<b>2. Code generation and assembly</b>: the compiler translates the C into assembly for the target CPU, and the assembler turns that into an <b>object file</b>: machine code (assembly in binary form) plus a table of the names it defines and the names it still needs.`,
        `<b>3. Linker</b>: merges the object files (and libraries) into one executable and resolves every name to an address.`,
      ]),
      P(`<b>make</b> is a separate utility that works out which of these steps need to be rerun after you change something. A <b>Makefile</b> describes how to build the program (next lesson).`),
      DIAGRAM("compile-pipeline", "The three stages, and the files that pass between them."),
      H("Stage 1: the preprocessor"),
      CODE(`
$ cpp tasks.c           run the preprocessor directly
$ gcc -E tasks.c        same thing: tell gcc to stop after preprocessing
`, "sh"),
      P(`Only lines starting with <code>#</code> are processed. The preprocessor does plain text substitution, which is why a macro can surprise you (the macro half of this topic is in the preprocessor lesson). The three things pasted in by <code>#include</code> that matter most for linking are <b>externs</b>, <b>typedefs</b> and <b>struct definitions</b>.`),
      H("Stage 2: code generation and assembly"),
      CODE(`
$ gcc -S -g -std=c11 -Wall -Werror list.c      writes list.s
$ gcc -c list.c                                 writes list.o
`, "sh"),
      NOTE(`<b>Correction:</b> the notes show <code>gcc -s</code> (lower case) for looking at the assembly, and <code>-std=cll</code>. The flag is capital <code>-S</code> and the standard is <code>-std=c11</code>. Also, <code>-S</code> writes assembly as <i>text</i> (<code>list.s</code>), which you can read. The object file with the machine code in binary is produced by <code>-c</code> (<code>list.o</code>).`),
      TABLE(["Flag", "Meaning"], [
        ["<code>-E</code>", "stop after the preprocessor, print the result"],
        ["<code>-S</code>", "stop after generating assembly, write <code>file.s</code>"],
        ["<code>-c</code>", "compile and assemble to <code>file.o</code>, do not link"],
        ["<code>-o name</code>", "name of the output file"],
        ["<code>-g</code>", "keep debug information (needed by gdb)"],
        ["<code>-Wall</code> <code>-Werror</code>", "turn on common warnings, treat warnings as errors"],
        ["<code>-std=c11</code>", "language standard"],
        ["<code>-D</code><i>NAME</i>", "define a macro from the command line (<code>-DDEBUG</code>)"],
        ["<code>-I</code><i>dir</i>", "add a directory to search for headers"],
        ["<code>-lm</code>, <code>-lpthread</code>", "link the maths library, link the pthreads library"],
      ]),
      H("Stage 3: the linker"),
      P(`The compiler works on one file at a time. When <code>main.c</code> calls <code>total()</code>, the compiler only needs the prototype, and leaves a note in <code>main.o</code>: "I need a function called total". The linker reads the notes in all the object files, matches each to a definition, and writes the executable. If a name is needed and never defined you get <code>undefined reference</code>. If it is defined more than once you get <code>multiple definition</code>.`),
      DIAGRAM("linking-multi-file"),
      CODE(`
$ gcc -c util.c                    produces util.o
$ gcc myprog.c util.o -o myprog    compile myprog.c and link with util.o
`, "sh"),
      P(`After changing one <code>.c</code> file you only need to recompile that file into its <code>.o</code> and then relink all the <code>.o</code> files to produce the executable. This is the saving that Makefiles automate.`),
      H("Compile errors versus link errors"),
      TABLE(["Message", "Stage", "Usual cause"], [
        ["<code>error: 'hits' undeclared</code>", "compiler", "no declaration in this file: add <code>extern int hits;</code> or include the header"],
        ["<code>undefined reference to 'area'</code>", "linker", "declared but defined nowhere, a <code>static</code> function used from another file, or a file left off the command line"],
        ["<code>multiple definition of 'x'</code>", "linker", "defined in a header included by several files, or the same function written twice"],
        ["<code>redefinition of 'struct point'</code>", "compiler", "a header included twice without guards"],
      ]),
      QUIZ("l2q1", "Which command leaves you with <code>util.o</code> but no executable?", ["gcc util.c", "gcc -E util.c", "gcc -c util.c", "gcc -S util.c"], 2, "-c compiles and assembles but does not link. -S stops earlier and writes util.s (text), -E stops at preprocessing, and plain gcc util.c would try to link and fail for lack of main."),
      H("Dynamically shared libraries"),
      P(`Libraries can be <b>statically linked</b> (the library code is copied into the executable at link time) or <b>dynamically linked</b> (the executable only records which shared library it needs, and the system loads it at run time, not at compile time). The notes ask for the trade-offs:`),
      TABLE(["", "Static linking", "Dynamic (shared) linking"], [
        ["Size", "bigger executable, code copied into every program", "smaller executable, one copy of the library in memory shared by many programs"],
        ["Dependencies", "self-contained, runs anywhere the CPU matches", "the right library version must exist on the machine"],
        ["Updates", "must relink and redistribute to fix a library bug", "replace the library file and every program benefits"],
        ["Start-up", "no loading step", "small cost to find and load the library"],
      ]),
      P(`<b>Security</b>: yes, there are issues with dynamic libraries. Because the library is found and loaded when the program starts, an attacker who can replace the library file, or change where the loader looks, can intercept the launch of the application and run their own code in it. The same weakness applies to a tampered executable file itself. The command <code>ldd program</code> lists the shared libraries a program will load.`),
      H("Conditional preprocessor directives"),
      P(`Directives for choosing code at compile time: <code>#ifdef</code>, <code>#ifndef</code>, <code>#if</code>, <code>#else</code>, <code>#elif</code>, <code>#endif</code>, <code>#undef</code>. This is how header guards and <code>-DDEBUG</code> switches work. Passing <code>-DDEBUG</code> on the command line is the same as putting <code>#define DEBUG 1</code> at the top of every file.`),
      QUIZ("l2q2", "<code>main.o</code> and <code>util.o</code> both exist, and you edit only <code>util.c</code>. What is the minimum work needed to get an up-to-date program?", ["Recompile both .c files, then link", "Recompile util.c to util.o, then relink both .o files", "Just relink, the .o files update themselves", "Run the preprocessor again on main.c"], 1, "main.o is still valid because main.c did not change (unless util.h did). The new util.o must be built, and then the linker has to run again because the executable contains the old code."),
    ],
  });

  /* ======================================================================== l3 */
  add({
    id: "l3", slug: "makefiles", title: "Makefiles", ref: "Tutorial 2, Tutorial 3, Tutorial 7",
    brief: [
      P(`<b>make</b> reads a file called <code>Makefile</code> and rebuilds only what is out of date. A rule has a <b>target</b> (the file to make), its <b>dependencies</b> (the files it is built from) and a <b>recipe</b> (the shell commands that build it). If any dependency is newer than the target, make runs the recipe.`),
      CODE(`
hello: hello.c
\tgcc -o hello hello.c
`, "make"),
      WARN(`The recipe line must begin with a single <b>tab</b>, not spaces. Spaces give <code>missing separator</code>.`),
      P(`With no arguments make builds the <b>first</b> target in the file, which is why Makefiles usually start with <code>all</code>. A rule with no dependencies, such as <code>clean</code>, always runs when asked for. Variables like <code>CC=gcc</code> keep flags in one place and are used as <code>$(CC)</code>.`),
      DIAGRAM("make-graph"),
    ],
    missions: [
      {
        id: "first", title: "Write your first Makefile",
        text: `In <code>first/</code>, write a <code>Makefile</code> with one rule that builds <code>hello</code> from <code>hello.c</code>. Then <code>make hello</code> and run <code>./hello</code>.`,
        files: {
          "first/hello.c": T`
#include <stdio.h>

int main(void) {
    printf("hello from make\n");
    return 0;
}
`,
        },
        hint: `Line 1: <code>hello: hello.c</code>. Line 2: a tab, then the gcc command.`,
        check: (sh, w) => {
          const r = w.sh("cd first && rm -f hello && make hello && ./hello");
          return r.status === 0 && /gcc/.test(r.out) && /hello from make\n$/.test(r.out) && /\n\t\S/.test(w.read("first/Makefile") || "");
        },
        solution: { files: { "first/Makefile": M`
hello: hello.c
~gcc -o hello hello.c
` }, cmds: ["cd first", "make hello", "./hello"] },
      },
      {
        id: "tab", title: "Fix missing separator",
        text: `In <code>tab/</code> the Makefile was written with spaces and make refuses it. Run <code>make</code> to see the error, then fix the Makefile so it builds.`,
        files: {
          "tab/hello.c": T`
#include <stdio.h>

int main(void) {
    printf("tabs matter\n");
    return 0;
}
`,
          "tab/Makefile": T`
hello: hello.c
    gcc -o hello hello.c
`,
        },
        hint: `Delete the leading spaces on the recipe line and type a real tab.`,
        check: (sh, w) => {
          const r = w.sh("cd tab && make && ./hello");
          return r.status === 0 && /tabs matter\n$/.test(r.out) && /\n\tgcc/.test(w.read("tab/Makefile") || "");
        },
        solution: { files: { "tab/Makefile": M`
hello: hello.c
~gcc -o hello hello.c
` }, cmds: ["cd tab", "make", "./hello"] },
      },
      {
        id: "default", title: "Make the right target the default",
        text: `In <code>dflt/</code>, typing <code>make</code> runs <code>clean</code> and builds nothing, because it is the first rule. Reorder the Makefile so that plain <code>make</code> builds both programs <code>a</code> and <code>b</code>.`,
        files: {
          "dflt/a.c": T`
#include <stdio.h>

int main(void) {
    printf("A\n");
    return 0;
}
`,
          "dflt/b.c": T`
#include <stdio.h>

int main(void) {
    printf("B\n");
    return 0;
}
`,
          "dflt/Makefile": M`
clean:
~rm -f a b

all: a b

a: a.c
~gcc -o a a.c

b: b.c
~gcc -o b b.c
`,
        },
        hint: `make builds the first target it finds. Move <code>all</code> to the top.`,
        check: (sh, w) => {
          const r = w.sh("cd dflt && make && ./a && ./b");
          return r.status === 0 && /A\nB\n$/.test(r.out);
        },
        solution: { files: { "dflt/Makefile": M`
all: a b

a: a.c
~gcc -o a a.c

b: b.c
~gcc -o b b.c

clean:
~rm -f a b
` }, cmds: ["cd dflt", "make", "./a", "./b"] },
      },
      {
        id: "vars", title: "Variables and a clean target",
        text: `In <code>vars/</code>, the Makefile hard-codes the compiler and flags. Introduce <code>CC=gcc</code> and <code>CFLAGS=-Wall -std=c11</code>, use them in the recipe, and add a <code>clean</code> target that removes <code>prog</code>.`,
        files: {
          "vars/util.h": T`
#ifndef UTIL_H
#define UTIL_H

int twice(int x);

#endif
`,
          "vars/util.c": T`
#include "util.h"

int twice(int x) {
    return 2 * x;
}
`,
          "vars/main.c": T`
#include <stdio.h>
#include "util.h"

int main(void) {
    printf("%d\n", twice(21));
    return 0;
}
`,
          "vars/Makefile": M`
prog: main.c util.c
~gcc -Wall -std=c11 -o prog main.c util.c
`,
        },
        hint: `Variables are set as <code>NAME=value</code> and used as <code>$(NAME)</code>. Remember the tab before <code>rm</code>.`,
        check: (sh, w) => {
          const mf = w.read("vars/Makefile") || "";
          if (!/^CC\s*=\s*gcc\s*$/m.test(mf) || !/^CFLAGS\s*=.*-Wall.*-std=c11/m.test(mf) || !/\$\(CC\)/.test(mf) || !/\$\(CFLAGS\)/.test(mf)) return false;
          const a = w.sh("cd vars && make && ./prog");
          if (a.status !== 0 || !/gcc -Wall -std=c11/.test(a.out) || !/42\n$/.test(a.out)) return false;
          const b = w.sh("cd vars && make && make clean && if [ -e prog ]; then echo PRESENT; else echo GONE; fi");
          return b.status === 0 && /GONE\n$/.test(b.out);
        },
        solution: { files: { "vars/Makefile": M`
CC=gcc
CFLAGS=-Wall -std=c11

prog: main.c util.c
~$(CC) $(CFLAGS) -o prog main.c util.c

clean:
~rm -f prog
` }, cmds: ["cd vars", "make", "./prog", "make clean"] },
      },
      {
        id: "objs", title: "Object rules and header dependencies",
        text: `In <code>objs/</code>, the Makefile rebuilds everything every time. Rewrite it with rules for <code>main.o</code> and <code>stack.o</code> (each depending on its <code>.c</code> and on <code>stack.h</code>) and a <code>prog</code> rule that links them. Afterwards, <code>touch stack.c</code> must rebuild only <code>stack.o</code>, while <code>touch stack.h</code> rebuilds both objects.`,
        files: {
          "objs/stack.h": T`
#ifndef STACK_H
#define STACK_H

typedef struct {
    int data[16];
    int count;
} Stack;

void push(Stack *s, int v);
int pop(Stack *s);

#endif
`,
          "objs/stack.c": T`
#include "stack.h"

void push(Stack *s, int v) {
    s->data[s->count++] = v;
}

int pop(Stack *s) {
    return s->data[--s->count];
}
`,
          "objs/main.c": T`
#include <stdio.h>
#include "stack.h"

int main(void) {
    Stack s = {{0}, 0};
    for (int i = 1; i <= 3; i++) push(&s, i);
    for (int i = 0; i < 3; i++) printf("%d\n", pop(&s));
    return 0;
}
`,
          "objs/Makefile": M`
CC=gcc
CFLAGS=-Wall -std=c11

prog: main.c stack.c stack.h
~$(CC) $(CFLAGS) -o prog main.c stack.c

clean:
~rm -f prog *.o
`,
        },
        hint: `Object rules use <code>-c</code>: <code>$(CC) $(CFLAGS) -c main.c</code>. The link rule is <code>$(CC) main.o stack.o -o prog</code>.`,
        check: (sh, w) => {
          const count = (t, re) => (t.match(re) || []).length;
          const base = w.sh("cd objs && rm -f prog *.o && make && ./prog");
          if (base.status !== 0 || !/3\n2\n1\n$/.test(base.out)) return false;
          const a = w.sh("cd objs && rm -f prog *.o && make && touch stack.c && make").out;
          if (count(a, /-c .*main\.c/g) !== 1 || count(a, /-c .*stack\.c/g) !== 2) return false;
          const b = w.sh("cd objs && rm -f prog *.o && make && touch stack.h && make").out;
          if (count(b, /-c .*main\.c/g) !== 2 || count(b, /-c .*stack\.c/g) !== 2) return false;
          const c = w.sh("cd objs && rm -f prog *.o && make && make");
          return c.status === 0 && count(c.out, /-c .*main\.c/g) === 1;
        },
        solution: { files: { "objs/Makefile": M`
CC=gcc
CFLAGS=-Wall -std=c11

prog: main.o stack.o
~$(CC) main.o stack.o -o prog

main.o: main.c stack.h
~$(CC) $(CFLAGS) -c main.c

stack.o: stack.c stack.h
~$(CC) $(CFLAGS) -c stack.c

clean:
~rm -f prog *.o
` }, cmds: ["cd objs", "make", "touch stack.c", "make", "./prog"] },
      },
      {
        id: "debugmk", title: "Add a debug target",
        text: `In <code>dbgmk/</code>, <code>main.c</code> prints <code>Pushing n</code> lines only when <code>DEBUG</code> is true. Add a <code>debug</code> target that builds <code>prog</code> with <code>-g -DDEBUG</code>. Plain <code>make</code> must still build the quiet version.`,
        files: {
          "dbgmk/stack.h": T`
#ifndef STACK_H
#define STACK_H

typedef struct {
    int data[16];
    int count;
} Stack;

void push(Stack *s, int v);
int pop(Stack *s);

#endif
`,
          "dbgmk/stack.c": T`
#include "stack.h"

void push(Stack *s, int v) {
    s->data[s->count++] = v;
}

int pop(Stack *s) {
    return s->data[--s->count];
}
`,
          "dbgmk/main.c": T`
#include <stdio.h>
#include "stack.h"

int main(void) {
    Stack s = {{0}, 0};
    int n = 3;
    for (int i = 0; i < n; i++) {
#if DEBUG
        printf("Pushing %d\n", i);
#endif
        push(&s, i);
    }
    printf("top is %d\n", pop(&s));
    return 0;
}
`,
          "dbgmk/Makefile": M`
CC=gcc
CFLAGS=-Wall -std=c11

all: prog

prog: main.c stack.c stack.h
~$(CC) $(CFLAGS) -o prog main.c stack.c

clean:
~rm -f prog
`,
        },
        hint: `A new rule: <code>debug: main.c stack.c stack.h</code> with its own recipe that adds <code>-g -DDEBUG</code>.`,
        check: (sh, w) => {
          const d = w.sh("cd dbgmk && rm -f prog && make debug && ./prog");
          if (d.status !== 0 || !/Pushing 2\n/.test(d.out) || !/top is 2\n$/.test(d.out)) return false;
          const q = w.sh("cd dbgmk && rm -f prog && make && ./prog");
          return q.status === 0 && !/Pushing/.test(q.out) && /top is 2\n$/.test(q.out) && /-g/.test(w.read("dbgmk/Makefile") || "");
        },
        solution: { files: { "dbgmk/Makefile": M`
CC=gcc
CFLAGS=-Wall -std=c11

all: prog

prog: main.c stack.c stack.h
~$(CC) $(CFLAGS) -o prog main.c stack.c

debug: main.c stack.c stack.h
~$(CC) $(CFLAGS) -g -DDEBUG -o prog main.c stack.c

clean:
~rm -f prog
` }, cmds: ["cd dbgmk", "make debug", "./prog"] },
      },
    ],
    notes: [
      H("What make is for"),
      P(`<b>make</b> is a simple utility that works out when small pieces of a program need recompiling. A <b>Makefile</b> gives you a scriptable build system for assembling bigger C projects. It interprets a set of rules and runs the compiler and linker as necessary. The rules normally live in a file called <code>Makefile</code> or <code>makefile</code>. Make compares file timestamps: a target is rebuilt only if it is missing or older than one of its dependencies.`),
      H("Make rules"),
      LIST([
        `<b>target</b>: the name of the file you want to make`,
        `one or more <b>dependencies</b>: the files the target is built from`,
        `an <b>action</b> (also called a recipe): a shell command that creates the target`,
      ]),
      CODE(`
<target_name> : [dependencies]
\t<command>

hello: hello.c
\tgcc hello.c -o hello
`, "make"),
      NOTE(`Makefiles are whitespace sensitive: the recipe line must start with a <b>single tab</b>. In the notes' example <code>fibonacci : fibonacci.c</code> followed by <code>gcc -o fibonacci fibonacci.c</code>, <code>fibonacci</code> is the target, <code>fibonacci.c</code> is the dependency, and the whole <code>gcc ...</code> line is the action (the <code>-o</code> is just a gcc option naming the output file).`),
      CODE(`
$ make hello
gcc -o hello hello.c
`, "sh"),
      P(`Every rule of this kind is the same except for the file name, so make provides default rules for common situations. These can be overridden, and rules for new files can be added. The structure is a tree: to make <code>A</code> from <code>B</code> and <code>C</code>, make first makes <code>B</code> and <code>C</code> by their own rules, then runs the command that combines them.`),
      CODE(`
A: B C
\tcommand to combine B and C
B:
\tcommand to make B
C:
\tcommand to make C
`, "make"),
      DIAGRAM("make-graph"),
      H("Several targets and all"),
      CODE(`
all: float sumNumbers casting

float: float.c
\tgcc -o float float.c

sumNumbers: sumNumbers.c
\tgcc -o sumNumbers sumNumbers.c

casting: casting.c
\tgcc -o casting casting.c
`, "make"),
      P(`<code>make all</code> builds everything <code>all</code> depends on. Because <code>all</code> comes first, plain <code>make</code> does the same. Asking for one target, <code>make float</code>, builds only that program. A rule can also build an object, as in the notes' <code>test: test.c</code> with <code>gcc -c test.c -o test.o</code>, but it only runs when you ask for <code>make test</code> or something depends on it.`),
      H("Rules without dependencies"),
      P(`It is often useful to write rules that have no dependencies and so always run when asked for. The standard example is a rule that cleans up the file space:`),
      CODE(`
program_binary: program.c
\tgcc program.c -o program_binary

clean:
\trm program_binary
`, "make"),
      P(`<code>make clean</code> removes the binary. Using <code>rm -f</code> stops <code>make clean</code> failing when the file is already gone. On a real machine, add the line <code>.PHONY: clean</code> so make never confuses the target with a file that happens to be called <code>clean</code>.`),
      H("Make variables"),
      P(`Make has a variable (macro) facility: you set a value once, <code>Variable_name = any character sequence</code>, and substitute it with <code>$(Variable_name)</code> (braces <code>\${NAME}</code> also work). Use variables for the compiler, the flags and file lists.`),
      CODE(`
CC=gcc
all: float sumNumbers casting

float: float.c
\t$(CC) -o float float.c

sumNumbers: sumNumbers.c
\t$(CC) -o sumNumbers sumNumbers.c

casting: casting.c
\t$(CC) -o casting casting.c
`, "make"),
      H("A two-file build"),
      CODE(`
CC=gcc
CFLAGS=-Wall -Werror
DEBUG=-fsanitize=address -g

build: main.c stack.c
\t$(CC) -c $(CFLAGS) stack.c
\t$(CC) -c $(CFLAGS) main.c
\t$(CC) stack.o main.o -o exe
`, "make"),
      P(`This produces two object files and then combines them into one program. Splitting it so each object has its own rule, with the header as a dependency, is what lets make rebuild only what changed: touch <code>stack.c</code> and only <code>stack.o</code> and the link step rerun, touch <code>stack.h</code> and everything that includes it rebuilds.`),
      NOTE(`<b>Correction:</b> the notes' variable list defines <code>CFLAGS</code> and <code>DEBUG</code> but the recipes use <code>$(FLAGS)</code>, a name that is never set, so the flags would silently be empty. Use one name consistently (the conventional one is <code>CFLAGS</code>). The sanitiser flag also needs a value: <code>-fsanitize=address</code>, not bare <code>-fsanitize</code>.`),
      H("Controlling debug output from the Makefile"),
      P(`When a long program has many <code>printf</code> statements for debugging, wrap them in a preprocessor test and switch them from the Makefile with <code>-DDEBUG</code>:`),
      CODE(`
for (int i = 0; i < n; i++) {
#if DEBUG
    printf("Pushing %d\\n", i);
#endif
    push(s, i);
}
`, "c"),
      H("The notes' full Makefile"),
      CODE(`
CC=gcc
FLAGS=-Wall -Werror
DEBUG=-fsanitize=address -g -DDEBUG
DEPS=main.o stack.o
TARGET=program

all: $(TARGET)

$(TARGET): $(DEPS)
\t$(CC) $(FLAGS) $^ -o $@

%.o: %.c
\t$(CC) $(FLAGS) -c $< -o $@

debug: $(DEPS)
\t$(CC) $(FLAGS) $(DEBUG) $^ -o $(TARGET)

clean:
\trm -f *.o
`, "make"),
      LIST([
        `<code>$^</code> is all the dependencies, <code>$@</code> is the file being generated, <code>$&lt;</code> is the first dependency. These are called <b>automatic variables</b>.`,
        `<code>%.o: %.c</code> is a <b>pattern rule</b>: it says how to build any <code>.o</code> from the <code>.c</code> of the same name, so you do not write one rule per file.`,
        `The notes also leave a <code>lib:</code> rule with the dependencies and script blank, as an exercise: on a real machine it would collect object files into a static library with <code>ar</code>.`,
      ]),
      NOTE(`<b>Correction:</b> in the notes the pattern rule is written <code>$(CC) $(FLAGS) $^ -o $@</code>. Without <code>-c</code> gcc would try to link a single object file into a program and fail for lack of <code>main</code>. A pattern rule that builds objects needs <code>-c</code>, and <code>$&lt;</code> is the better variable here. Also, the <code>debug</code> rule must rebuild the objects with <code>-DDEBUG</code>, so on a real machine run <code>make clean</code> first or make it compile from the <code>.c</code> files.`),
      NOTE(`The practice Makefiles in this lesson spell out each rule, and use variables only inside recipes. The simulated <code>make</code> handles plain rules, variables, dependencies and timestamps. Pattern rules, automatic variables and <code>.PHONY</code> are standard GNU make features, so try them on a real machine.`),
      H("Common errors"),
      TABLE(["Message", "Cause"], [
        ["<code>missing separator</code>", "the recipe line starts with spaces, not a tab, or a line is not a rule or assignment"],
        ["<code>No rule to make target 'x'</code>", "a dependency file does not exist and no rule builds it (often a typo or a missing file)"],
        ["<code>Nothing to be done for 'all'</code> / <code>'x' is up to date</code>", "no dependency is newer than the target: not an error"],
        ["<code>No targets specified and no makefile found</code>", "you are in the wrong directory, or the file is not called Makefile"],
        ["<code>*** [Makefile:3: hello] Error 1</code>", "a recipe command failed; read the compiler message above it"],
      ]),
      QUIZ("l3q1", "A Makefile has <code>prog: main.o util.o</code>, <code>main.o: main.c util.h</code> and <code>util.o: util.c util.h</code>. You edit only <code>util.h</code> and run <code>make</code>. What is rebuilt?", ["Only prog", "Only util.o and prog", "main.o, util.o and prog", "Nothing, headers are not tracked"], 2, "Both object rules list util.h as a dependency, so both objects are older than it and rebuild, and then prog is relinked. If a rule omits the header from its dependencies, make has no way to know the object is stale."),
    ],
  });

  /* ======================================================================== l4 */
  add({
    id: "l4", slug: "funcptr", title: "Function pointers", ref: "Lecture 5, Tutorial 6",
    brief: [
      P(`A function lives in memory too, so it has an address. A <b>function pointer</b> holds that address, typically the first instruction of the function, and you can call through it. The declaration reads inside out: <code>int (*fptr)(void) = foo;</code> says <code>fptr</code> is a pointer to a function taking nothing and returning <code>int</code>. The brackets around <code>*fptr</code> matter: without them it declares a function returning <code>int *</code>.`),
      P(`Function pointers let code choose behaviour at run time. <code>qsort</code> takes a <b>comparator</b>, so one sort works for any type. A <b>dispatch table</b> (an array of function pointers) replaces a long chain of <code>if</code>s. A <b>callback</b> is a function you hand to someone else to call later, as with <code>signal</code>.`),
      DIAGRAM("function-pointer-table"),
      CODE(`
int add(int a, int b) { return a + b; }

int (*op)(int, int) = add;     /* pointer to function */
int r = op(3, 4);              /* r is 7 */
`, "c"),
    ],
    missions: [
      {
        id: "fixsyntax", title: "Fix the function pointer declarations",
        text: `In <code>fix/</code>, <code>fp.c</code> has three function pointer mistakes. Repair them so it prints <code>7</code> and then <code>12</code>.`,
        files: {
          "fix/fp.c": T`
#include <stdio.h>

int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }

int apply(int *f(int, int), int x, int y) {
    return f(x, y);
}

int main(void) {
    int *op(int, int) = add;
    printf("%d\n", op(3, 4));
    printf("%d\n", apply(mul(), 3, 4));
    return 0;
}
`,
        },
        hint: `Put the star and the name in brackets: <code>int (*op)(int, int)</code>. To pass a function, write its name without brackets.`,
        check: (sh, w) => {
          const s = w.read("fix/fp.c") || "";
          if (!/int\s*\(\s*\*\s*op\s*\)\s*\(/.test(s) || !/int\s*\(\s*\*\s*f\s*\)\s*\(/.test(s) || /mul\s*\(\s*\)/.test(s)) return false;
          const r = w.run("fix/fp.c");
          return r.status === 0 && r.out === "7\n12\n";
        },
        solution: {
          files: {
            "fix/fp.c": T`
#include <stdio.h>

int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }

int apply(int (*f)(int, int), int x, int y) {
    return f(x, y);
}

int main(void) {
    int (*op)(int, int) = add;
    printf("%d\n", op(3, 4));
    printf("%d\n", apply(mul, 3, 4));
    return 0;
}
`,
          },
          cmds: ["cd fix", "gcc -o fp fp.c", "./fp"],
        },
      },
      {
        id: "calc", title: "A calculator dispatch table",
        text: `In <code>calc/</code>, <code>calc.c</code> reads <code>a op b</code> (such as <code>6 + 3</code>) and works out which table slot to use. Fill the table with the four functions and call through it. Unknown operators print <code>bad operator</code>.`,
        files: {
          "calc/calc.c": T`
#include <stdio.h>

int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }
int mul(int a, int b) { return a * b; }
int divide(int a, int b) { return b == 0 ? 0 : a / b; }

int main(void) {
    int a, b;
    char op;
    int (*table[4])(int, int);
    /* TODO: fill table with add, sub, mul, divide */
    if (scanf("%d %c %d", &a, &op, &b) != 3) return 1;
    int index = -1;
    if (op == '+') index = 0;
    if (op == '-') index = 1;
    if (op == '*') index = 2;
    if (op == '/') index = 3;
    if (index < 0) {
        printf("bad operator\n");
        return 1;
    }
    printf("%d\n", table[index](a, b));
    return 0;
}
`,
        },
        hint: `<code>int (*table[4])(int, int) = {add, sub, mul, divide};</code>`,
        check: (sh, w) => {
          const t = (input) => B(w, "calc", "calc.c", `printf '${input}\\n' | `);
          const cases = [["6 + 3", "9\n"], ["6 * 7", "42\n"], ["9 - 12", "-3\n"], ["20 / 4", "5\n"]];
          for (const [i, o] of cases) { const r = t(i); if (r.status !== 0 || r.out !== o) return false; }
          const bad = t("5 ^ 2");
          return bad.out === "bad operator\n" && bad.status !== 0;
        },
        solution: {
          files: {
            "calc/calc.c": T`
#include <stdio.h>

int add(int a, int b) { return a + b; }
int sub(int a, int b) { return a - b; }
int mul(int a, int b) { return a * b; }
int divide(int a, int b) { return b == 0 ? 0 : a / b; }

int main(void) {
    int a, b;
    char op;
    int (*table[4])(int, int) = {add, sub, mul, divide};
    if (scanf("%d %c %d", &a, &op, &b) != 3) return 1;
    int index = -1;
    if (op == '+') index = 0;
    if (op == '-') index = 1;
    if (op == '*') index = 2;
    if (op == '/') index = 3;
    if (index < 0) {
        printf("bad operator\n");
        return 1;
    }
    printf("%d\n", table[index](a, b));
    return 0;
}
`,
          },
          cmds: ["cd calc", "gcc -o calc calc.c", "echo 6 + 3 | ./calc"],
        },
      },
      {
        id: "qsort", title: "Sort structs with qsort",
        text: `In <code>sorting/</code>, <code>people.c</code> reads lines like <code>ann 31</code> and calls <code>qsort</code>, but the comparator <code>by_age</code> is a stub. Write it so people print from youngest to oldest.`,
        files: {
          "sorting/people.c": T`
#include <stdio.h>
#include <stdlib.h>

struct person {
    char name[20];
    int age;
};

int by_age(const void *a, const void *b) {
    /* TODO: cast to const struct person * and compare the ages */
    return 0;
}

int main(void) {
    struct person people[10];
    int n = 0;
    while (n < 10 && scanf("%19s %d", people[n].name, &people[n].age) == 2) n++;
    qsort(people, n, sizeof(struct person), by_age);
    for (int i = 0; i < n; i++) printf("%s %d\n", people[i].name, people[i].age);
    return 0;
}
`,
        },
        hint: `The comparator returns negative, zero or positive, like <code>strcmp</code>. Return <code>pa->age - pb->age</code> or <code>(pa->age > pb->age) - (pa->age < pb->age)</code>.`,
        check: (sh, w) => {
          const one = B(w, "sorting", "people.c", "printf 'ann 31\\nbob 25\\ncy 40\\ndee 19\\n' | ");
          const two = B(w, "sorting", "people.c", "printf 'x 5\\ny 3\\nz 9\\nw 1\\nv 7\\n' | ");
          return one.status === 0 && one.out === "dee 19\nbob 25\nann 31\ncy 40\n" && two.out === "w 1\ny 3\nx 5\nv 7\nz 9\n";
        },
        solution: {
          files: {
            "sorting/people.c": T`
#include <stdio.h>
#include <stdlib.h>

struct person {
    char name[20];
    int age;
};

int by_age(const void *a, const void *b) {
    const struct person *pa = a;
    const struct person *pb = b;
    return pa->age - pb->age;
}

int main(void) {
    struct person people[10];
    int n = 0;
    while (n < 10 && scanf("%19s %d", people[n].name, &people[n].age) == 2) n++;
    qsort(people, n, sizeof(struct person), by_age);
    for (int i = 0; i < n; i++) printf("%s %d\n", people[i].name, people[i].age);
    return 0;
}
`,
          },
          cmds: ["cd sorting", "gcc -o people people.c", "printf 'ann 31\\nbob 25\\n' | ./people"],
        },
      },
      {
        id: "map", title: "Write map and reduce",
        text: `In <code>map/</code>, write <code>map.c</code>. <code>map(a, n, f)</code> replaces each element by <code>f(element)</code>. <code>reduce(a, n, start, f)</code> folds the array with a two-argument function, starting from <code>start</code>. The provided <code>main.c</code> should then print the three lines it expects.`,
        files: {
          "map/map.h": T`
#ifndef MAP_H
#define MAP_H

void map(int *a, int n, int (*f)(int));
int reduce(int *a, int n, int start, int (*f)(int, int));

#endif
`,
          "map/map.c": T`
#include "map.h"

void map(int *a, int n, int (*f)(int)) {
    /* TODO */
}

int reduce(int *a, int n, int start, int (*f)(int, int)) {
    /* TODO */
    return start;
}
`,
          "map/main.c": T`
#include <stdio.h>
#include "map.h"

int square(int x) { return x * x; }
int negate(int x) { return -x; }
int add(int a, int b) { return a + b; }
int biggest(int a, int b) { return a > b ? a : b; }

int main(void) {
    int v[5] = {3, 1, 4, 1, 5};
    map(v, 5, square);
    for (int i = 0; i < 5; i++) printf("%d ", v[i]);
    printf("\n");
    printf("sum %d\n", reduce(v, 5, 0, add));
    map(v, 5, negate);
    printf("max %d\n", reduce(v, 5, v[0], biggest));
    return 0;
}
`,
        },
        hint: `<code>map</code>: <code>a[i] = f(a[i]);</code> in a loop. <code>reduce</code>: <code>acc = f(acc, a[i]);</code> and return <code>acc</code>.`,
        check: (sh, w) => {
          const r = B(w, "map", "main.c map.c");
          return r.status === 0 && r.out === "9 1 16 1 25 \nsum 52\nmax -1\n";
        },
        solution: {
          files: {
            "map/map.c": T`
#include "map.h"

void map(int *a, int n, int (*f)(int)) {
    for (int i = 0; i < n; i++) a[i] = f(a[i]);
}

int reduce(int *a, int n, int start, int (*f)(int, int)) {
    int acc = start;
    for (int i = 0; i < n; i++) acc = f(acc, a[i]);
    return acc;
}
`,
          },
          cmds: ["cd map", "gcc -o prog main.c map.c", "./prog"],
        },
      },
      {
        id: "lookup", title: "Choose the function at run time",
        text: `In <code>lookup/</code>, <code>cmd.c</code> has a table of named commands. Read a word and a number (such as <code>square 7</code>), find the word in the table, and print the result of calling its function. If the word is not in the table print <code>unknown command</code> and exit with status 1.`,
        files: {
          "lookup/cmd.c": T`
#include <stdio.h>
#include <string.h>

int square(int x) { return x * x; }
int negate(int x) { return -x; }
int twice(int x) { return 2 * x; }

struct command {
    const char *name;
    int (*fn)(int);
};

struct command commands[] = {
    {"square", square},
    {"negate", negate},
    {"twice", twice},
};

int main(void) {
    char word[32];
    int x;
    if (scanf("%31s %d", word, &x) != 2) return 1;
    /* TODO: search commands for word and print the result of fn(x) */
    printf("unknown command\n");
    return 1;
}
`,
        },
        hint: `Loop <code>i</code> from 0 to <code>sizeof commands / sizeof commands[0]</code> and compare with <code>strcmp</code>.`,
        check: (sh, w) => {
          const t = input => B(w, "lookup", "cmd.c", `printf '${input}\\n' | `);
          const a = t("square 7"), b = t("negate 5"), c = t("twice 21"), d = t("cube 2");
          return a.status === 0 && a.out === "49\n" && b.out === "-5\n" && c.out === "42\n" && d.out === "unknown command\n" && d.status !== 0;
        },
        solution: {
          files: {
            "lookup/cmd.c": T`
#include <stdio.h>
#include <string.h>

int square(int x) { return x * x; }
int negate(int x) { return -x; }
int twice(int x) { return 2 * x; }

struct command {
    const char *name;
    int (*fn)(int);
};

struct command commands[] = {
    {"square", square},
    {"negate", negate},
    {"twice", twice},
};

int main(void) {
    char word[32];
    int x;
    if (scanf("%31s %d", word, &x) != 2) return 1;
    for (int i = 0; i < (int)(sizeof commands / sizeof commands[0]); i++) {
        if (strcmp(word, commands[i].name) == 0) {
            printf("%d\n", commands[i].fn(x));
            return 0;
        }
    }
    printf("unknown command\n");
    return 1;
}
`,
          },
          cmds: ["cd lookup", "gcc -o cmd cmd.c", "echo square 7 | ./cmd"],
        },
      },
    ],
    notes: [
      H("What a function pointer is"),
      P(`A <b>function pointer</b> is an address that refers to an area of memory containing executable code, typically the first instruction of the function. The program can jump to or call that code by putting the address in the right place. The declaration of a function pointer looks like this:`),
      CODE(`
type (*f)(param declaration ...)
`, "c"),
      P(`The <code>*</code> inside the brackets makes <code>f</code> a pointer, and what it points to has "function" type (not <code>int</code>, <code>char</code>, and so on), which you can dereference and call. Reading the notes' example piece by piece:`),
      CODE(`
int foo();                 /* function foo: returns int, name is foo           */
int (*fptr)() = foo;       /* fptr: a variable that stores a pointer to foo    */
int r = fptr();            /* call through the pointer                         */
int s = (*fptr)();         /* the same call, written with explicit dereference */
`, "c"),
      LIST([
        `Returns <code>int</code>.`,
        `Accepts parameters in the brackets after the name. Empty brackets in a declaration mean "unspecified"; write <code>(void)</code> for "none" in modern C.`,
        `The name of the function is <code>foo</code>. The name of the pointer is <code>fptr</code>.`,
        `So <code>fptr</code> is a variable which stores a pointer to a function, <code>foo</code>.`,
      ]),
      WARN(`<code>int (*f)(int)</code> is a pointer to a function. <code>int *f(int)</code> is a function that returns <code>int *</code>. The brackets around <code>*f</code> are the whole difference. A function name by itself already means its address, so <code>f = add</code> and <code>f = &amp;add</code> are the same. <code>f = add()</code> is a <i>call</i>, not the address.`),
      H("Arrays of function pointers and typedef"),
      CODE(`
int (*table[4])(int, int) = {add, sub, mul, divide};
int r = table[2](6, 7);                 /* calls mul: 42 */

typedef int (*binop)(int, int);          /* a name for the pointer type */
binop table2[4] = {add, sub, mul, divide};
`, "c"),
      P(`A typedef makes signatures readable: <code>void map(int *a, int n, binop f)</code>. The index into the table is your "switch", and the code that uses the table never has to change when you add an operation.`),
      H("Applications of function pointers"),
      LIST([
        `<b>Making functions that work on multiple data types.</b> You can use quicksort on different types without redefining it for each, as long as it has a way to compare which of two items comes first: a <b>comparator</b> function (<code>comparator(string a, string b)</code>, and likewise for <code>char</code>, <code>int</code> or any struct member). We do not rewrite the sort for every type, we only supply a new comparator.`,
        `<b>Behaviour chosen at run time.</b> Sometimes we do not know which function we must use at compile time, and can only know during run time (a command typed by the user, an entry in a configuration file, an event that arrives).`,
        `<b>Callbacks.</b> You hand a function to library code, which calls it back when something happens. <code>signal(SIGINT, handler)</code> is exactly this (see the signals lesson).`,
      ]),
      H("qsort and comparators"),
      CODE(`
void qsort(void *base, size_t nmemb, size_t size,
           int (*compar)(const void *, const void *));

int by_age(const void *a, const void *b) {
    const struct person *pa = a;
    const struct person *pb = b;
    return pa->age - pb->age;       /* negative: a first, 0: equal, positive: b first */
}

qsort(people, n, sizeof(struct person), by_age);
`, "c"),
      P(`The comparator receives pointers to two <i>elements</i> as <code>const void *</code> (it has no idea of the type) and casts them back. For integers prefer <code>(x > y) - (x < y)</code> to a plain subtraction, which can overflow. For strings in an array of <code>char *</code> the elements are <code>char *</code>, so the arguments are really <code>char **</code>.`),
      H("Looking at the assembly"),
      P(`To look at the assembly code of a C file, compile with <code>gcc -S file.c</code>: it writes <code>file.s</code>. A call through a function pointer shows up as an indirect call (a call to an address held in a register) instead of a call to a named label.`),
      NOTE(`<b>Correction:</b> the notes write <code>gcc -s</code> (lower case). The assembly flag is capital <code>-S</code>; lower case <code>-s</code> strips the symbol table from the executable.`),
      QUIZ("l4q1", "What does <code>int (*p)(char *);</code> declare?", ["A function p taking char * and returning int *", "A pointer p to a function taking char * and returning int", "An int pointer p initialised with a char", "An array of pointers to int"], 1, "The brackets bind the star to p first, so p is a pointer, and what it points to is a function taking a char * and returning int. Without the brackets, int *p(char *) would be a function returning int *."),
      QUIZ("l4q2", "Given <code>int (*ops[2])(int, int) = {add, mul};</code>, what does <code>ops[1](3, 4)</code> evaluate to?", ["7", "12", "Compile error, ops[1] is not callable", "It depends on the order of the functions in the file"], 1, "ops[1] is the second entry, mul, and ops[1](3, 4) calls it. The order in the initialiser decides the slot, not the order of definitions in the file."),
    ],
  });

  /* ======================================================================== s1 */
  add({
    id: "s1", slug: "signals", title: "Signals and errno", ref: "Lecture 5, Tutorial 6",
    brief: [
      P(`A <b>signal</b> is a software interrupt. When one arrives, the process stops what it is doing, runs a <b>signal handler</b>, and then carries on where it left off. No code is skipped, only interrupted. Signals come from other processes (<code>kill</code>), from you (Ctrl-C sends SIGINT), or from the OS (an invalid memory access raises SIGSEGV).`),
      P(`Register a handler with <code>signal(SIGINT, handler)</code>. The handler must be <code>void handler(int)</code>. Keep it tiny: usually it only sets a flag that the main code checks. Use <code>SIG_IGN</code> to ignore a signal and <code>SIG_DFL</code> to restore the default.`),
      DIAGRAM("signal-flow"),
      CODE(`
#include <signal.h>

volatile sig_atomic_t interrupted = 0;

void impatient(int sig) {
    interrupted = 1;
}
/* in main: signal(SIGINT, impatient); */
`, "c"),
      P(`Alongside, failed system calls report why through the global <b>errno</b>. <code>perror</code> and <code>strerror</code> turn the number into words.`),
    ],
    missions: [
      {
        id: "catch", title: "Catch SIGINT",
        text: `In <code>catch/</code>, the program sends itself SIGINT with <code>raise</code> but never registers the handler, so the default action kills it. Register <code>impatient</code> with <code>signal</code> so it prints <code>Whoops, interrupted</code> and exits normally.`,
        files: {
          "catch/catch.c": T`
#include <stdio.h>
#include <signal.h>

volatile sig_atomic_t interrupted = 0;

void impatient(int sig) {
    interrupted = 1;
}

int main(void) {
    /* TODO: register impatient for SIGINT */
    raise(SIGINT);
    while (!interrupted) {
    }
    printf("Whoops, interrupted\n");
    return 0;
}
`,
        },
        hint: `<code>signal(SIGINT, impatient);</code> before the <code>raise</code>.`,
        check: (sh, w) => {
          const r = w.run("catch/catch.c");
          return r.status === 0 && !r.signal && r.out === "Whoops, interrupted\n";
        },
        solution: {
          files: {
            "catch/catch.c": T`
#include <stdio.h>
#include <signal.h>

volatile sig_atomic_t interrupted = 0;

void impatient(int sig) {
    interrupted = 1;
}

int main(void) {
    signal(SIGINT, impatient);
    raise(SIGINT);
    while (!interrupted) {
    }
    printf("Whoops, interrupted\n");
    return 0;
}
`,
          },
          cmds: ["cd catch", "gcc -o catch catch.c", "./catch"],
        },
      },
      {
        id: "alarm", title: "Wake up with SIGALRM",
        text: `In <code>alarm/</code>, the handler is registered but nothing ever triggers it, so after five one-second sleeps the program gives up. Ask for a SIGALRM in 2 seconds so it prints <code>Time is up</code>.`,
        files: {
          "alarm/wait.c": T`
#include <stdio.h>
#include <signal.h>
#include <unistd.h>

volatile sig_atomic_t toolong = 0;

void wakeup(int arg) {
    toolong = 1;
}

int main(void) {
    signal(SIGALRM, wakeup);
    /* TODO: ask the OS for a SIGALRM in 2 seconds */
    printf("Waiting...\n");
    for (int i = 0; i < 5 && !toolong; i++) sleep(1);
    if (toolong) printf("Time is up\n");
    else printf("The alarm never came\n");
    return 0;
}
`,
        },
        hint: `<code>alarm(2);</code>`,
        check: (sh, w) => {
          const r = w.run("alarm/wait.c");
          return r.status === 0 && r.out === "Waiting...\nTime is up\n";
        },
        solution: {
          files: {
            "alarm/wait.c": T`
#include <stdio.h>
#include <signal.h>
#include <unistd.h>

volatile sig_atomic_t toolong = 0;

void wakeup(int arg) {
    toolong = 1;
}

int main(void) {
    signal(SIGALRM, wakeup);
    alarm(2);
    printf("Waiting...\n");
    for (int i = 0; i < 5 && !toolong; i++) sleep(1);
    if (toolong) printf("Time is up\n");
    else printf("The alarm never came\n");
    return 0;
}
`,
          },
          cmds: ["cd alarm", "gcc -o wait wait.c", "./wait"],
        },
      },
      {
        id: "ignore", title: "Ignore, then restore the default",
        text: `In <code>ignore/</code>, make the program ignore SIGINT so <code>survived</code> prints, then restore the default action so the second <code>raise</code> terminates the process (so <code>not reached</code> never prints).`,
        files: {
          "ignore/ign.c": T`
#include <stdio.h>
#include <signal.h>

int main(void) {
    printf("start\n");
    fflush(stdout);
    /* TODO: ignore SIGINT */
    raise(SIGINT);
    printf("survived\n");
    fflush(stdout);
    /* TODO: restore the default action */
    raise(SIGINT);
    printf("not reached\n");
    return 0;
}
`,
        },
        hint: `<code>signal(SIGINT, SIG_IGN);</code> then <code>signal(SIGINT, SIG_DFL);</code>`,
        check: (sh, w) => {
          const r = w.run("ignore/ign.c");
          return r.out === "start\nsurvived\n" && !!r.signal;
        },
        solution: {
          files: {
            "ignore/ign.c": T`
#include <stdio.h>
#include <signal.h>

int main(void) {
    printf("start\n");
    fflush(stdout);
    signal(SIGINT, SIG_IGN);
    raise(SIGINT);
    printf("survived\n");
    fflush(stdout);
    signal(SIGINT, SIG_DFL);
    raise(SIGINT);
    printf("not reached\n");
    return 0;
}
`,
          },
          cmds: ["cd ignore", "gcc -o ign ign.c", "./ign"],
        },
      },
      {
        id: "usr1", title: "Count signals with kill and getpid",
        text: `In <code>usr1/</code>, read a number n from standard input and send SIGUSR1 to the process itself n times with <code>kill(getpid(), SIGUSR1)</code>. The handler counts them, and the program prints <code>received n</code>.`,
        files: {
          "usr1/count.c": T`
#include <stdio.h>
#include <signal.h>
#include <unistd.h>

volatile sig_atomic_t count = 0;

void on_usr1(int sig) {
    count++;
}

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) return 1;
    signal(SIGUSR1, on_usr1);
    /* TODO: send SIGUSR1 to this process n times */
    printf("received %d\n", count);
    return 0;
}
`,
        },
        hint: `A <code>for</code> loop around <code>kill(getpid(), SIGUSR1);</code>`,
        check: (sh, w) => {
          const a = w.run("usr1/count.c", { stdin: "3\n" });
          const b = w.run("usr1/count.c", { stdin: "5\n" });
          return a.out === "received 3\n" && b.out === "received 5\n" && a.status === 0;
        },
        solution: {
          files: {
            "usr1/count.c": T`
#include <stdio.h>
#include <signal.h>
#include <unistd.h>

volatile sig_atomic_t count = 0;

void on_usr1(int sig) {
    count++;
}

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) return 1;
    signal(SIGUSR1, on_usr1);
    for (int i = 0; i < n; i++) kill(getpid(), SIGUSR1);
    printf("received %d\n", count);
    return 0;
}
`,
          },
          cmds: ["cd usr1", "gcc -o count count.c", "echo 3 | ./count"],
        },
      },
      {
        id: "errno", title: "Report failures with errno",
        text: `In <code>errno/</code>, <code>opener.c</code> reads a file name and opens it, but crashes when the file is missing. Check <code>fopen</code>, and on failure print <code>cannot open NAME: </code> followed by <code>strerror(errno)</code>, then return 1. Try it on <code>notes.txt</code> and on a file that does not exist.`,
        files: {
          "errno/notes.txt": "alpha\nbeta\n",
          "errno/opener.c": T`
#include <stdio.h>
#include <errno.h>
#include <string.h>

int main(void) {
    char name[64];
    if (scanf("%63s", name) != 1) return 1;
    FILE *f = fopen(name, "r");
    /* TODO: if fopen failed, print the message and return 1 */
    char line[100];
    if (fgets(line, sizeof line, f)) printf("first line: %s", line);
    fclose(f);
    return 0;
}
`,
        },
        hint: `<code>if (f == NULL) { printf("cannot open %s: %s\\n", name, strerror(errno)); return 1; }</code>`,
        check: (sh, w) => {
          const bad = w.sh("cd errno && gcc -o chk_bin opener.c && echo missing.txt | ./chk_bin && echo ok || echo failed");
          if (bad.out !== "cannot open missing.txt: No such file or directory\nfailed\n") return false;
          const good = w.sh("cd errno && gcc -o chk_bin opener.c && echo notes.txt | ./chk_bin && echo ok || echo failed");
          return good.out === "first line: alpha\nok\n";
        },
        solution: {
          files: {
            "errno/opener.c": T`
#include <stdio.h>
#include <errno.h>
#include <string.h>

int main(void) {
    char name[64];
    if (scanf("%63s", name) != 1) return 1;
    FILE *f = fopen(name, "r");
    if (f == NULL) {
        printf("cannot open %s: %s\n", name, strerror(errno));
        return 1;
    }
    char line[100];
    if (fgets(line, sizeof line, f)) printf("first line: %s", line);
    fclose(f);
    return 0;
}
`,
          },
          cmds: ["cd errno", "gcc -o opener opener.c", "echo missing.txt | ./opener", "echo notes.txt | ./opener"],
        },
      },
    ],
    notes: [
      H("Signals (soft signals)"),
      LIST([
        `A process can communicate with another using a <b>signal</b>. Signals are a form of software interrupt, which is why they are called "soft" signals.`,
        `Execution is interrupted and a function call is made at that point to a user-specified function. When the function returns, execution is resumed.`,
        `They are useful for dealing with <b>asynchronous events</b>, such as a button press by the user.`,
        `A signal can be generated by one process for another using the <code>kill</code> system call.`,
        `Signals are also generated by the OS, for example when an access outside memory bounds is attempted (a segmentation fault, SIGSEGV).`,
      ]),
      H("Exceptional flow control"),
      P(`When a signal arrives it interrupts the current program flow and invokes a function called the <b>signal handler</b>, which knows what to do for that signal. The handler body runs, and once it concludes execution returns to the main flow. No code is ever skipped, it is only ever interrupted.`),
      DIAGRAM("signal-flow"),
      STEP("s1sig", () => g.TRACES.signal(), "Step through a SIGINT being caught: main is interrupted, the handler runs, main resumes."),
      H("Standard signals"),
      P(`Use <code>man 7 signal</code> to see all the standard signals, their numbers and their default actions. The ones to know:`),
      TABLE(["Name", "Number (Linux x86)", "Default action", "Typical cause"], [
        ["<code>SIGHUP</code>", "1", "terminate", "terminal closed"],
        ["<code>SIGINT</code>", "2", "terminate", "Ctrl-C in the terminal"],
        ["<code>SIGKILL</code>", "9", "terminate", "<code>kill -9</code>; cannot be caught, blocked or ignored"],
        ["<code>SIGSEGV</code>", "11", "terminate, core dump", "invalid memory access"],
        ["<code>SIGALRM</code>", "14", "terminate", "timer set by <code>alarm()</code> expired"],
        ["<code>SIGTERM</code>", "15", "terminate", "polite request to quit (default of <code>kill</code>)"],
        ["<code>SIGUSR1</code>, <code>SIGUSR2</code>", "10, 12", "terminate", "free for your own use"],
        ["<code>SIGCHLD</code>", "17", "ignore", "a child process stopped or exited"],
        ["<code>SIGSTOP</code>", "19", "stop", "cannot be caught, blocked or ignored"],
      ]),
      P(`You can send a signal from the shell. List process ids with <code>ps -A | grep name</code>, then <code>kill pid</code> (SIGTERM) or <code>kill -SIGINT pid</code>, for example to stop a running <code>cat</code>. Inside a program the same thing is the <code>kill(pid, sig)</code> system call.`),
      P(`Include <code>&lt;signal.h&gt;</code> and, for <code>sleep</code>, <code>usleep</code>, <code>alarm</code> and <code>getpid</code>, <code>&lt;unistd.h&gt;</code>.`),
      H("Catching signals with signal()"),
      CODE(`
#include <stdio.h>
#include <signal.h>
#include <unistd.h>

int interrupted = 0;

void impatient(int arg) {
    interrupted = 1;
}

int main() {
    void (*variable)(int arg) = impatient;
    signal(SIGINT, variable);

    while (!interrupted) {
        usleep(10);
    }
    printf("Woops Interrupted");
    return 0;
}
`, "c"),
      LIST([
        `<code>signal(int signal_type, function_pointer)</code> registers the function to run for that signal. The notes first store the function in a variable <code>void (*variable)(int arg)</code> and pass it: a function pointer (see the previous lesson). <code>signal(SIGINT, impatient)</code> does the same.`,
        `Signal types are constants (enum-like values such as <code>SIGINT</code>).`,
        `The function being pointed to <b>must have a void return type and a single int parameter</b> (the signal number), as the man page says.`,
        `Special handler values: <code>SIG_IGN</code> ignores the signal, <code>SIG_DFL</code> restores the default action. <code>signal</code> returns the previous handler, or <code>SIG_ERR</code> on failure.`,
        `A flag that the handler writes and main reads should be <code>volatile sig_atomic_t</code>: <code>volatile</code> stops the compiler caching it in a register so the loop sees the change, and <code>sig_atomic_t</code> is a type that can be written in one indivisible step. The notes use plain <code>int</code>, which usually works but is not guaranteed.`,
        `Run it and press Ctrl-C in a real terminal, and the loop ends. If a program does not print the last line, remember stdout is buffered: <code>printf</code> without a newline may not appear until the buffer is flushed, and not at all if the process is killed. Use <code>fflush(stdout)</code> or end the line with <code>\\n</code>.`,
      ]),
      H("A timeout with SIGALRM"),
      CODE(`
#include <stdio.h>
#include <signal.h>
#include <unistd.h>

int toolong = 0;

void wakeup(int arg) {
    toolong = 1;
}

int main(void) {
    toolong = 0;
    signal(SIGALRM, wakeup);
    alarm(3);                  /* SIGALRM will be delivered in 3 seconds */
    printf("You have 3 seconds to enter a number : ");
    int x;
    scanf("%d", &x);
    if (toolong == 1) {
        printf("Sorry, you took too long\\n");
        printf("Program Terminated\\n");
        return 1;
    }
    printf("blue skies, happiness and unicorns %d\\n", x);
    return 0;
}
`, "c"),
      P(`<code>alarm(3)</code> starts a countdown; the signal is delivered 3 seconds after the call, wherever the program is by then. The handler only sets the flag, and the code after <code>scanf</code> checks it. When the signal arrives during a blocking call such as <code>scanf</code> or <code>read</code>, that call is interrupted (it can return early with <code>errno</code> set to <code>EINTR</code>, depending on how the handler was installed). <code>alarm(0)</code> cancels a pending alarm.`),
      H("Missing signals"),
      P(`If a signal arrives while we are busy executing the handler for a signal, we can <b>miss</b> it. Standard signals are not queued: the kernel only remembers that a signal of that type is pending, so two SIGUSR1s that arrive together can be delivered as one. That is why a handler should do as little as possible, using little CPU time, and why the good pattern is to set a flag (turn a 0 into a 1) and do the real work in the main code.`),
      NOTE(`The notes say even <code>printf</code> in a handler is "very expensive, it uses stack chunks and permissions". The more serious problem is that <code>printf</code> is not <b>async-signal-safe</b>: if the signal arrives while main is in the middle of <code>printf</code> or <code>malloc</code>, calling them again from the handler can corrupt their internal state or deadlock. In handlers stick to setting <code>volatile sig_atomic_t</code> flags, or call safe functions such as <code>write</code> and <code>_exit</code>.`),
      QUIZ("s1q1", "A handler for SIGUSR1 is running. Three more SIGUSR1 signals arrive before it returns. How many more times does the handler run?", ["Three, signals are queued", "Zero, they are all lost", "At most once more, because the pending signal is a single flag", "Exactly once per second"], 2, "Standard signals are not queued. While the first is being handled, one further SIGUSR1 can be remembered as pending and the rest merge into it. Counting signals with a handler is therefore unreliable, which is also why handlers must be quick."),
      H("sigaction"),
      P(`The notes also say a signal can be caught using <code>sigaction()</code>. It is the more portable, more controllable interface: you fill in a <code>struct sigaction</code> (the handler, a mask of signals to block while the handler runs, and flags) and call <code>sigaction(SIGINT, &amp;sa, NULL)</code>. The behaviour of the older <code>signal()</code> differs slightly between systems, so serious code prefers <code>sigaction</code>. The practice missions use <code>signal()</code>, which is all the course examples need.`),
      H("errno"),
      P(`Most C functions report errors through their return value, or through their parameters. There is also a second mechanism: a global variable called <b>errno</b>. A failed system call (or library call such as <code>fopen</code>) typically sets <code>errno</code> to an integer saying what went wrong. Two companions turn the number into text:`),
      LIST([
        `<code>perror("prefix")</code> prints <code>prefix: description</code> to standard error.`,
        `<code>strerror(errno)</code> returns the description as a string, so you can print it yourself.`,
      ]),
      CODE(`
#include <stdio.h>
#include <errno.h>
#include <string.h>

int main(void) {
    errno = 0;                          /* initialise before the call */
    FILE *f = fopen("missing.txt", "r");
    if (f == NULL) {
        int saved = errno;              /* save it immediately after */
        perror("fopen");                /* fopen: No such file or directory */
        printf("code %d: %s\\n", saved, strerror(saved));
        return 1;
    }
    fclose(f);
    return 0;
}
`, "c"),
      P(`Use <code>man errno</code> to see the values it takes. Common ones: <code>ENOENT</code> (2, no such file or directory), <code>EACCES</code> (13, permission denied), <code>EEXIST</code> (17, file exists), <code>EINTR</code> (4, interrupted by a signal), <code>EINVAL</code> (22, invalid argument).`),
      LIST([
        `<code>errno</code> is set by the <b>last call that sets it</b>, and a successful call does not reset it to zero. Only look at it right after a call that has just reported failure.`,
        `Multiple things can go wrong in a program, so it is poor practice not to reset <code>errno</code> to 0 before a call you intend to check. <b>Initialise it to zero before the call, and save the value immediately after.</b> Anything in between (even a <code>printf</code>) can change it.`,
        `Include <code>&lt;errno.h&gt;</code>. Always check return values first (<code>NULL</code> from <code>fopen</code>, <code>-1</code> from <code>open</code>, <code>read</code>, <code>write</code>), then use <code>errno</code> to find out why.`,
      ]),
      QUIZ("s1q2", "Which is the correct handler type for <code>signal()</code>?", ["int handler(void)", "void handler(int)", "void handler(void)", "void handler(int, int)"], 1, "signal expects a pointer to a function taking the signal number as one int and returning void."),
    ],
  });

  /* ======================================================================== s2 */
  add({
    id: "s2", slug: "lowio", title: "Low-level file I/O", ref: "Lecture 5, Tutorial 6",
    brief: [
      P(`Under <code>fopen</code> and <code>printf</code> sits the operating system's own interface. A file is an integer called a <b>file descriptor</b>. Every process starts with three open: <b>0</b> standard input, <b>1</b> standard output and <b>2</b> standard error. <code>open</code> returns the next free number, or <code>-1</code> on failure (and sets <code>errno</code>). The calls are <code>open</code>, <code>read</code>, <code>write</code>, <code>close</code> and <code>lseek</code>, from <code>&lt;fcntl.h&gt;</code> and <code>&lt;unistd.h&gt;</code>.`),
      P(`<code>read(fd, buf, n)</code> returns the number of bytes read, <code>0</code> at end of file and <code>-1</code> on error. It may return fewer bytes than you asked for, so you loop until it returns 0. Unlike <code>stdio</code>, these calls are unbuffered: each one is a system call.`),
      DIAGRAM("fd-table"),
      CODE(`
int fd = open("file.txt", O_RDONLY);
if (fd == -1) { perror("open"); return 1; }
char buf[100];
ssize_t n = read(fd, buf, sizeof buf);
write(1, buf, n);
close(fd);
`, "c"),
    ],
    missions: [
      {
        id: "fds", title: "Write to descriptors 1 and 2",
        text: `In <code>fds/</code>, use <code>write</code> (not <code>printf</code>) to send <code>hello</code> and a newline to standard output, and <code>oops</code> and a newline to standard error.`,
        files: {
          "fds/hello.c": T`
#include <unistd.h>

int main(void) {
    /* TODO: write "hello\n" to fd 1 and "oops\n" to fd 2 */
    return 0;
}
`,
        },
        hint: `<code>write(1, "hello\\n", 6);</code> The last argument is the number of bytes.`,
        check: (sh, w) => {
          const r = w.run("fds/hello.c");
          return r.status === 0 && r.out === "hello\n" && r.err === "oops\n";
        },
        solution: {
          files: {
            "fds/hello.c": T`
#include <unistd.h>

int main(void) {
    write(1, "hello\n", 6);
    write(2, "oops\n", 5);
    return 0;
}
`,
          },
          cmds: ["cd fds", "gcc -o hello hello.c", "./hello"],
        },
      },
      {
        id: "readback", title: "Write a file, then read it back",
        text: `In <code>readback/</code>, create <code>note.txt</code> with <code>open</code> (write only, create, truncate, mode 0644), write the text and close it. Then open it again read-only, read it into a buffer and <code>write</code> it to standard output.`,
        files: {
          "readback/store.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *text = "low level io\n";
    /* TODO 1: open note.txt for writing, write text, close */
    /* TODO 2: open note.txt for reading, read into buf, write it to fd 1 */
    return 0;
}
`,
        },
        hint: `Flags combine with <code>|</code>: <code>O_WRONLY | O_CREAT | O_TRUNC</code>, and the third argument to <code>open</code> is the mode <code>0644</code>. Write exactly <code>strlen(text)</code> bytes.`,
        check: (sh, w) => {
          const r = w.sh("cd readback && gcc -o chk_bin store.c && ./chk_bin && cat note.txt");
          return r.status === 0 && r.out === "low level io\nlow level io\n";
        },
        solution: {
          files: {
            "readback/store.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    const char *text = "low level io\n";
    int fd = open("note.txt", O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd == -1) { perror("open"); return 1; }
    write(fd, text, strlen(text));
    close(fd);

    fd = open("note.txt", O_RDONLY);
    if (fd == -1) { perror("open"); return 1; }
    char buf[64];
    ssize_t n = read(fd, buf, sizeof buf);
    if (n == -1) { perror("read"); return 1; }
    write(1, buf, n);
    close(fd);
    return 0;
}
`,
          },
          cmds: ["cd readback", "gcc -o store store.c", "./store"],
        },
      },
      {
        id: "mycat", title: "Fix the cat clone",
        text: `In <code>mycat/</code>, <code>mycat.c</code> only prints the first 16 bytes of a file, because it reads once. Loop with the small buffer until <code>read</code> returns 0 so it prints all of <code>data.txt</code>.`,
        files: {
          "mycat/data.txt": "line one: the quick brown fox\nline two: jumps over\nline three: the lazy dog\n",
          "mycat/mycat.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>

int main(int argc, char *argv[]) {
    if (argc != 2) {
        fprintf(stderr, "usage: mycat file\n");
        return 2;
    }
    int fd = open(argv[1], O_RDONLY);
    if (fd == -1) {
        perror(argv[1]);
        return 1;
    }
    char buf[16];
    ssize_t n = read(fd, buf, sizeof buf);
    write(1, buf, n);
    close(fd);
    return 0;
}
`,
        },
        hint: `<code>while ((n = read(fd, buf, sizeof buf)) > 0) write(1, buf, n);</code> Write back only the <code>n</code> bytes you got.`,
        check: (sh, w) => {
          const data = w.read("mycat/data.txt");
          const r = w.sh("cd mycat && gcc -o chk_bin mycat.c && ./chk_bin data.txt");
          if (r.status !== 0 || r.out !== data) return false;
          const bad = w.sh("cd mycat && gcc -o chk_bin mycat.c && ./chk_bin nope.txt || echo failed");
          return bad.out === "failed\n";
        },
        solution: {
          files: {
            "mycat/mycat.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>

int main(int argc, char *argv[]) {
    if (argc != 2) {
        fprintf(stderr, "usage: mycat file\n");
        return 2;
    }
    int fd = open(argv[1], O_RDONLY);
    if (fd == -1) {
        perror(argv[1]);
        return 1;
    }
    char buf[16];
    ssize_t n;
    while ((n = read(fd, buf, sizeof buf)) > 0) {
        write(1, buf, n);
    }
    if (n == -1) perror("read");
    close(fd);
    return n == -1;
}
`,
          },
          cmds: ["cd mycat", "gcc -o mycat mycat.c", "./mycat data.txt"],
        },
      },
      {
        id: "mycp", title: "Write a file copier",
        text: `In <code>mycp/</code>, finish <code>mycp.c</code>: <code>./mycp src dst</code> copies <code>src</code> to <code>dst</code> (creating or truncating it, mode 0644) with a read/write loop using a 32 byte buffer. If it cannot open the source it must report with <code>perror</code> and exit with status 1.`,
        files: {
          "mycp/src.txt": "The quick brown fox jumps over the lazy dog.\nSecond line, a little longer than the buffer size so that it needs several reads.\n",
          "mycp/mycp.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>

int main(int argc, char *argv[]) {
    if (argc != 3) {
        fprintf(stderr, "usage: mycp src dst\n");
        return 2;
    }
    /* TODO: open src for reading and dst for writing (create it, truncate it, mode 0644) */
    /* TODO: copy with a read/write loop using a 32 byte buffer */
    /* TODO: close both; on any error use perror and return 1 */
    return 0;
}
`,
        },
        hint: `Check each <code>open</code> for <code>-1</code>. Inside the loop, write back exactly the number of bytes <code>read</code> returned.`,
        check: (sh, w) => {
          const ok = w.sh("cd mycp && gcc -o chk_bin mycp.c && ./chk_bin src.txt dst.txt && cmp src.txt dst.txt && echo same");
          if (!/same\n$/.test(ok.out)) return false;
          const bad = w.sh("cd mycp && gcc -o chk_bin mycp.c && ./chk_bin nope.txt dst.txt || echo failed");
          return bad.out === "failed\n";
        },
        solution: {
          files: {
            "mycp/mycp.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>

int main(int argc, char *argv[]) {
    if (argc != 3) {
        fprintf(stderr, "usage: mycp src dst\n");
        return 2;
    }
    int in = open(argv[1], O_RDONLY);
    if (in == -1) { perror(argv[1]); return 1; }
    int out = open(argv[2], O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (out == -1) { perror(argv[2]); close(in); return 1; }
    char buf[32];
    ssize_t n;
    while ((n = read(in, buf, sizeof buf)) > 0) {
        if (write(out, buf, n) != n) { perror("write"); return 1; }
    }
    if (n == -1) { perror("read"); return 1; }
    close(in);
    if (close(out) == -1) { perror("close"); return 1; }
    return 0;
}
`,
          },
          cmds: ["cd mycp", "gcc -o mycp mycp.c", "./mycp src.txt dst.txt", "cmp src.txt dst.txt"],
        },
      },
      {
        id: "seek", title: "Jump around with lseek",
        text: `In <code>seek/</code>, <code>alpha.txt</code> holds <code>ABCDEFGHIJ</code> (no newline). Using <code>lseek</code>, print the byte at offset 4 and a newline, then the last three bytes of the file and a newline. It must work for any file of 4 or more bytes, not just this one.`,
        files: {
          "seek/alpha.txt": "ABCDEFGHIJ",
          "seek/tail3.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>

int main(void) {
    int fd = open("alpha.txt", O_RDONLY);
    if (fd == -1) { perror("alpha.txt"); return 1; }
    char c;
    /* TODO: lseek to offset 4, read one byte and print it with a newline */
    /* TODO: lseek relative to the end to print the last 3 bytes and a newline */
    close(fd);
    return 0;
}
`,
        },
        hint: `<code>lseek(fd, 4, SEEK_SET)</code> and <code>lseek(fd, -3, SEEK_END)</code>. Then <code>read</code> and <code>write</code>.`,
        check: (sh, w) => {
          const a = w.sh("cd seek && gcc -o chk_bin tail3.c && ./chk_bin");
          if (a.status !== 0 || a.out !== "E\nHIJ\n") return false;
          const b = w.sh("cd seek && gcc -o chk_bin tail3.c && printf 'abcdefghijklmnop' > alpha.txt && ./chk_bin");
          return b.out === "e\nnop\n";
        },
        solution: {
          files: {
            "seek/tail3.c": T`
#include <fcntl.h>
#include <unistd.h>
#include <stdio.h>

int main(void) {
    int fd = open("alpha.txt", O_RDONLY);
    if (fd == -1) { perror("alpha.txt"); return 1; }
    char c;
    char last[3];
    lseek(fd, 4, SEEK_SET);
    read(fd, &c, 1);
    write(1, &c, 1);
    write(1, "\n", 1);
    lseek(fd, -3, SEEK_END);
    read(fd, last, 3);
    write(1, last, 3);
    write(1, "\n", 1);
    close(fd);
    return 0;
}
`,
          },
          cmds: ["cd seek", "gcc -o tail3 tail3.c", "./tail3"],
        },
      },
      {
        id: "buffering", title: "Fix the output order",
        text: `In <code>buf/</code>, <code>mix.c</code> mixes <code>printf</code> and <code>write</code> and prints <code>BAC</code>. The <code>printf</code> text sits in the stdio buffer while <code>write</code> goes straight to the file descriptor. Make it print <code>ABC</code>.`,
        files: {
          "buf/mix.c": T`
#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("A");
    write(1, "B", 1);
    printf("C\n");
    return 0;
}
`,
        },
        hint: `Push the buffered text out before the <code>write</code> with <code>fflush(stdout)</code>.`,
        check: (sh, w) => {
          const a = w.run("buf/mix.c", { tty: false });
          const b = w.run("buf/mix.c", { tty: true });
          return a.status === 0 && a.out === "ABC\n" && b.out === "ABC\n";
        },
        solution: {
          files: {
            "buf/mix.c": T`
#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("A");
    fflush(stdout);
    write(1, "B", 1);
    printf("C\n");
    return 0;
}
`,
          },
          cmds: ["cd buf", "gcc -o mix mix.c", "./mix"],
        },
      },
    ],
    notes: [
      H("Low-level I/O and file descriptors"),
      P(`Low-level I/O is performed on <b>file descriptors</b>: integers that identify an open file. When a process starts, descriptor <b>0</b> is standard input, <b>1</b> is standard output and <b>2</b> is standard error (UNIX). The next file you open gets the lowest unused number, normally 3.`),
      DIAGRAM("fd-table"),
      P(`The low-level I/O functions in C are thin wrappers around system calls:`),
      TABLE(["Function", "Purpose"], [
        ["<code>creat</code>, <code>open</code>, <code>close</code>", "make or open a file, release a descriptor"],
        ["<code>read</code>, <code>write</code>", "transfer bytes through a descriptor"],
        ["<code>lseek</code>", "move the file position"],
        ["<code>ioctl</code>", "device-specific control operations"],
        ["<code>umask</code>", "set which permission bits are removed from newly created files"],
        ["<code>fcntl</code>", "manipulate file descriptors (flags, duplicate, locks)"],
      ]),
      NOTE(`Yes, it really is <code>creat</code>, not <code>create</code>. <code>creat(path, mode)</code> is the same as <code>open</code> with <code>O_WRONLY | O_CREAT | O_TRUNC</code>. The notes write "unmask": the function is <code>umask</code>. The manual pages are in section 2: <code>man 2 open</code>.`),
      H("Including headers"),
      CODE(`
#include <fcntl.h>      /* open, O_RDONLY, O_WRONLY, O_CREAT, ... */
#include <unistd.h>     /* read, write, close, lseek */
#include <stdio.h>      /* perror, printf */
#include <stdlib.h>     /* exit, EXIT_FAILURE */
#include <errno.h>      /* errno */
`, "c"),
      H("Opening a file"),
      CODE(`
int main(void) {
    int fd = open("file.txt", O_RDONLY);
    if (fd == -1) {
        perror("Unable to open File");
    }
    return 0;
}
`, "c"),
      P(`At the lower level everything is more compact: the file is an integer descriptor, and the mode is given as flag constants instead of a string like <code>"r"</code>. <code>open</code> returns <code>-1</code> on failure and sets <code>errno</code>, so <code>perror</code> tells you why.`),
      TABLE(["Flag", "Meaning"], [
        ["<code>O_RDONLY</code>", "read only"],
        ["<code>O_WRONLY</code>", "write only"],
        ["<code>O_RDWR</code>", "read and write"],
        ["<code>O_CREAT</code>", "create the file if it does not exist (then a third argument, the mode, is required)"],
        ["<code>O_TRUNC</code>", "if it exists, cut it to zero length"],
        ["<code>O_APPEND</code>", "every write goes to the end of the file"],
        ["<code>O_EXCL</code>", "with <code>O_CREAT</code>: fail if the file already exists"],
      ]),
      P(`Combine flags with <code>|</code>. The mode, for example <code>0644</code> (owner read and write, others read), is an octal number, and the system removes any bits set in the umask. The stdio mode strings map as <code>"r"</code> to <code>O_RDONLY</code>, <code>"w"</code> to <code>O_WRONLY | O_CREAT | O_TRUNC</code>, and <code>"a"</code> to <code>O_WRONLY | O_CREAT | O_APPEND</code>.`),
      H("read()"),
      CODE(`
int main(void) {
    int fd = open("file.txt", O_RDONLY);
    if (fd == -1) {
        printf("Unable to open the file\\n");
        return -1;
    }

    char buffer[100];
    ssize_t bytesRead = read(fd, buffer, sizeof(buffer));
    if (bytesRead == -1) {
        perror("Error reading file");
        close(fd);
        exit(EXIT_FAILURE);
    }
    printf("Bytes read : %zd\\n", bytesRead);
    write(1, buffer, bytesRead);
    close(fd);
    return 0;
}
`, "c"),
      LIST([
        `<code>ssize_t read(int fd, void *buf, size_t count)</code> returns the number of bytes actually read, <b>0 at end of file</b>, and <b>-1</b> on error.`,
        `It reads <i>up to</i> <code>count</code> bytes. It returns fewer if the file is shorter, and with pipes or terminals often returns fewer. So to read a whole file, loop until <code>read</code> returns 0.`,
        `The bytes are raw. <code>read</code> does not add a terminating <code>'\\0'</code>.`,
      ]),
      NOTE(`<b>Correction:</b> the notes' version prints <code>bytesRead</code> with <code>%d</code>, says it "prints 100" and prints the buffer with <code>printf("%100s", buffer)</code>. Three problems. <code>ssize_t</code> needs <code>%zd</code> (or a cast to <code>int</code>). The count is only 100 if the file has at least 100 bytes, otherwise it is the file size. And the buffer is not null-terminated, so <code>printf</code> with <code>%s</code> may run past the data. Write exactly the bytes you read with <code>write(1, buffer, bytesRead)</code>, or store a <code>'\\0'</code> after them first.`),
      H("Writing to a file and closing it"),
      CODE(`
int fd = open("file.txt", O_RDWR);
if (fd == -1) {
    printf("Unable to open the file\\n");
    return -1;
}

char buffer[100];
ssize_t bytesRead = read(fd, buffer, sizeof(buffer));
if (bytesRead == -1) {
    perror("Error reading file");
    close(fd);
    exit(EXIT_FAILURE);
}

const char *data = "Hello, World!";
ssize_t bytesWritten = write(fd, data, strlen(data));
if (bytesWritten == -1) {
    perror("Error writing to file");
    close(fd);
    exit(EXIT_FAILURE);
}

if (close(fd) == -1) {
    perror("Error closing file");
    exit(EXIT_FAILURE);
}
`, "c"),
      P(`Note how the mode constant changed to <code>O_RDWR</code> (read and write). <code>write(fd, data, n)</code> returns the number of bytes written (it can be fewer than requested) or <code>-1</code>. <code>close</code> can fail too, particularly for files on a network, so check it when losing data would matter.`),
      NOTE(`<b>Correction:</b> a file descriptor has a <b>position</b> that <code>read</code> and <code>write</code> both advance. In the notes' program the <code>read</code> of up to 100 bytes comes first, so <code>"Hello, World!"</code> is written <i>after</i> whatever was read, not at the start of the file. To write at the start use <code>lseek(fd, 0, SEEK_SET)</code> first, to add to the end open with <code>O_APPEND</code>, and to replace the file use <code>O_TRUNC</code>.`),
      H("lseek"),
      CODE(`
off_t lseek(int fd, off_t offset, int whence);

lseek(fd, 4, SEEK_SET);       /* to byte 4 from the start      */
lseek(fd, -3, SEEK_END);      /* to 3 bytes before the end     */
lseek(fd, 10, SEEK_CUR);      /* forward 10 from where we are  */
off_t size = lseek(fd, 0, SEEK_END);   /* returns the new position: the file size */
`, "c"),
      H("Working at this level: take extra care"),
      LIST([
        `<b>Buffering.</b> The stdio functions (<code>printf</code>, <code>fprintf</code>, <code>fgets</code>) collect data in a user-space buffer and make a system call only when it fills, on a newline for a terminal, or on <code>fflush</code> and exit. <code>read</code> and <code>write</code> go straight to the kernel. Mixing the two on the same stream gives surprising order, as in the practice mission. The notes' tutorial reminder: <b>do not forget to flush</b> to actually see the changes.`,
        `<b>Sharing versus exclusive access</b> (resource locking): several processes may use the same file, so use locks (<code>fcntl</code>, <code>flock</code>) when order matters.`,
        `<b>Errors and interruptions.</b> Check every return value. A call blocked in <code>read</code> may be interrupted by a signal and return <code>-1</code> with <code>errno == EINTR</code>; retry in that case.`,
        `<b>Notifications</b> (Linux): the kernel can tell you when a file changes (inotify) instead of you polling.`,
        `<b>Resource limit setting</b>: each process can have only so many descriptors open (see <code>ulimit -n</code>), so always <code>close</code> what you open.`,
        `<b>Performance.</b> Every system call costs. Reading one byte at a time with <code>read</code> is very slow, so use a reasonably sized buffer. That is the reason stdio buffers for you.`,
        `<code>fcntl</code> manipulates file descriptors (duplicate one, get or set flags, lock regions).`,
      ]),
      TABLE(["", "stdio (<code>FILE *</code>)", "low level (<code>int fd</code>)"], [
        ["Open", "<code>fopen(path, \"r\")</code>, returns NULL on failure", "<code>open(path, O_RDONLY)</code>, returns -1 on failure"],
        ["Read and write", "<code>fgets</code>, <code>fscanf</code>, <code>fread</code>, <code>fprintf</code>", "<code>read</code>, <code>write</code> on raw bytes"],
        ["Buffering", "buffered in user space", "none: each call is a system call"],
        ["Close", "<code>fclose(f)</code> (flushes)", "<code>close(fd)</code>"],
        ["Standard streams", "<code>stdin</code>, <code>stdout</code>, <code>stderr</code>", "descriptors 0, 1, 2"],
      ]),
      QUIZ("s2q1", "<code>read(fd, buf, 16)</code> returns 0. What does that mean?", ["An error occurred", "The file is empty, or the end of the file has been reached", "16 bytes were read", "The descriptor is closed"], 1, "read returns the number of bytes read. Zero means end of file (nothing more to read). Errors are reported as -1 with errno set."),
      QUIZ("s2q2", "A program prints with <code>printf(\"A\");</code>, then <code>write(1, \"B\", 1);</code>, then <code>printf(\"C\\n\");</code> and exits normally. What appears on a terminal?", ["ABC", "BAC", "CBA", "ACB"], 1, "write goes straight to the descriptor, so B appears at once. The text from printf waits in the stdio buffer until the newline (terminal) or the exit (file or pipe), and A and C come out together afterwards."),
    ],
  });
})(typeof window !== "undefined" ? window : globalThis);
