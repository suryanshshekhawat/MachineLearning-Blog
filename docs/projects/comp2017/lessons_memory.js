(function (g) {
  "use strict";
  const { P, H, CODE, NOTE, WARN, LIST, HTML, TABLE, QUIZ, STEP, DIAGRAM, REGIONS, PADDING, add } = g.COURSE;

  const C = String.raw;

  const ok = r => !!r && (!r.compile || r.compile.ok !== false) && !r.signal && r.status === 0;
  const prints = (r, out) => ok(r) && r.out === out;
  const hexes = s => (String(s).match(/0x[0-9a-f]+/gi) || []).map(h => parseInt(h, 16));
  const vgText = r => (r.out || "") + (r.err || "");
  const vgClean = r => /All heap blocks were freed/.test(vgText(r)) && !/Invalid (read|write|free)|definitely lost|indirectly lost|possibly lost|Mismatched/.test(vgText(r));
  const vg = (w, srcs, stdin) => w.sh(`gcc -g -o vgprog ${srcs} && ${stdin !== undefined ? `printf '${stdin}' | ` : ""}valgrind ./vgprog`);
  const count = (s, re) => ((s || "").match(re) || []).length;
  const lastIndex = (s, re) => { let i = -1, m; const r = new RegExp(re.source, "g"); while ((m = r.exec(s))) i = m.index; return i; };
  const fields = txt => { const o = {}; (txt || "").split("\n").forEach(l => { const m = l.match(/^\s*([^:\s][^:]*?)\s*:\s*(.*?)\s*$/); if (m) o[m[1]] = m[2]; }); return o; };
  const sameFields = (txt, want) => { const o = fields(txt); return Object.keys(want).every(k => o[k] === want[k]); };


  // ---------------------------------------------------------------- m1
  const WHERE_C = C`
#include <stdlib.h>

int a;
int nums_global[10];

int doit(int c) {
    static int d;
    d = d + c;
    return d;
}

void foo(void) {
    int nums_local[10];
    nums_local[0] = 1;
}

int main(void) {
    int b = 1;
    int *p;
    p = malloc(40);
    foo();
    int *other_nums = (int *)malloc(sizeof(int) * 10);
    free(other_nums);
    free(p);
    return doit(b) - 1;
}
`.replace(/^\n/, "");

  const ADDRS_START = C`
#include <stdio.h>
#include <stdlib.h>

int global_counter = 7;

int main(void) {
    static int kept = 1;
    int local = 3;
    int *heap = malloc(sizeof(int));
    printf("global: %p\n", (void *)&global_counter);
    /* TODO: print static, heap and stack the same way */
    free(heap);
    return 0;
}
`.replace(/^\n/, "");

  const ADDRS_SOL = C`
#include <stdio.h>
#include <stdlib.h>

int global_counter = 7;

int main(void) {
    static int kept = 1;
    int local = 3;
    int *heap = malloc(sizeof(int));
    printf("global: %p\n", (void *)&global_counter);
    printf("static: %p\n", (void *)&kept);
    printf("heap: %p\n", (void *)heap);
    printf("stack: %p\n", (void *)&local);
    free(heap);
    return 0;
}
`.replace(/^\n/, "");

  const HEAPCMP_START = C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    char *first = malloc(16);
    char *second = malloc(16);
    printf("first: %p\n", (void *)first);
    printf("second: %p\n", (void *)second);
    /* TODO: print "second is higher" or "second is lower" */
    free(first);
    free(second);
    return 0;
}
`.replace(/^\n/, "");

  const HEAPCMP_SOL = C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    char *first = malloc(16);
    char *second = malloc(16);
    printf("first: %p\n", (void *)first);
    printf("second: %p\n", (void *)second);
    if (second > first) {
        printf("second is higher\n");
    } else {
        printf("second is lower\n");
    }
    free(first);
    free(second);
    return 0;
}
`.replace(/^\n/, "");

  add({
    id: "m1", slug: "memory", title: "Program memory", ref: "Lecture 1, Lecture 4",
    brief: [
      P(`Every running C program sees a huge private range of <b>virtual</b> addresses, always larger than the RAM in the machine. The operating system maps pieces of it onto <b>physical</b> memory as needed. So when <code>printf("%p", &amp;number)</code> prints an address, it is a virtual one.`),
      P(`That virtual space is organised the same way for most programs: <b>code</b>, <b>static/global</b> data, the <b>heap</b> and the <b>stack</b>. Where a variable lives decides how long it lives and who cleans it up, so you should be able to say which area any variable is in.`),
      DIAGRAM("process-layout"),
      CODE(C`
int a;                  // static/global
int main() {
    int b;              // stack
    int *p;             // stack
    p = malloc(40);     // the 40 bytes are on the heap
}`),
    ],
    missions: [
      {
        id: "addrs", title: "Print four addresses",
        text: `Complete <code>addrs.c</code> so it prints the address of a global, a static local, a heap block and a stack local, each on its own line labelled <code>global:</code>, <code>static:</code>, <code>heap:</code>, <code>stack:</code>. Run it and look at how far apart they are.`,
        files: { "addrs.c": ADDRS_START },
        hint: `Use <code>%p</code> and cast to <code>(void *)</code>. For the heap line print the pointer itself, not its address.`,
        check: (sh, w) => {
          const r = w.run("addrs.c");
          if (!ok(r)) return false;
          const get = k => { const m = r.out.match(new RegExp("^" + k + ": (0x[0-9a-f]+)$", "mi")); return m ? m[1] : null; };
          const a = ["global", "static", "heap", "stack"].map(get);
          return a.every(Boolean) && new Set(a).size === 4 && /free\s*\(/.test(w.read("addrs.c") || "");
        },
        solution: { files: { "addrs.c": ADDRS_SOL }, cmds: ["gcc -o addrs addrs.c", "./addrs"] },
      },
      {
        id: "classify", title: "Which area is it in?",
        text: `<code>where.c</code> has the notes' storage example. In <code>classify.txt</code> write <code>static</code>, <code>stack</code> or <code>heap</code> after each name. For the pointers, answer about the pointer variable itself; the starred names are the memory they point to.`,
        files: {
          "where.c": WHERE_C,
          "classify.txt": "a:\nnums_global:\nd:\nb:\np:\nc:\nnums_local:\nother_nums:\n*p:\n*other_nums:\n",
        },
        hint: `A <code>static</code> local lives with the globals. Anything declared inside a function without <code>static</code> is in its frame. Memory from <code>malloc</code> is the heap.`,
        check: (sh, w) => sameFields(w.read("classify.txt"), {
          a: "static", nums_global: "static", d: "static",
          b: "stack", p: "stack", c: "stack", nums_local: "stack", other_nums: "stack",
          "*p": "heap", "*other_nums": "heap",
        }),
        solution: { files: { "classify.txt": "a: static\nnums_global: static\nd: static\nb: stack\np: stack\nc: stack\nnums_local: stack\nother_nums: stack\n*p: heap\n*other_nums: heap\n" } },
      },
      {
        id: "static", title: "Make the counter remember",
        text: `<code>counter.c</code> should print <code>1</code>, <code>2</code>, <code>3</code> on three calls, but it prints <code>1</code> three times. Fix it so the count survives between calls.`,
        files: {
          "counter.c": C`
#include <stdio.h>

int next_id(void) {
    int count = 0;
    count++;
    return count;
}

int main(void) {
    for (int i = 0; i < 3; i++) {
        printf("%d\n", next_id());
    }
    return 0;
}
`.replace(/^\n/, ""),
        },
        hint: `A normal local is created in the frame on every call. One keyword moves it to the static area.`,
        check: (sh, w) => prints(w.run("counter.c"), "1\n2\n3\n") && /static\s+int\s+count/.test(w.read("counter.c") || ""),
        solution: { files: { "counter.c": C`
#include <stdio.h>

int next_id(void) {
    static int count = 0;
    count++;
    return count;
}

int main(void) {
    for (int i = 0; i < 3; i++) {
        printf("%d\n", next_id());
    }
    return 0;
}
`.replace(/^\n/, "") }, cmds: ["gcc -o counter counter.c", "./counter"] },
      },
      {
        id: "uninit", title: "Fix the uninitialised local",
        text: `<code>sum.c</code> adds 1 to 5 into a local that was never given a starting value. That is undefined behaviour: it may print 15 on one run and junk on another. Initialise it so the answer is always <code>15</code>.`,
        files: {
          "sum.c": C`
#include <stdio.h>

int main(void) {
    int total;
    for (int i = 1; i <= 5; i++) {
        total += i;
    }
    printf("%d\n", total);
    return 0;
}
`.replace(/^\n/, ""),
        },
        check: (sh, w) => prints(w.run("sum.c"), "15\n") && /total\s*=\s*0/.test(w.read("sum.c") || ""),
        solution: { files: { "sum.c": C`
#include <stdio.h>

int main(void) {
    int total = 0;
    for (int i = 1; i <= 5; i++) {
        total += i;
    }
    printf("%d\n", total);
    return 0;
}
`.replace(/^\n/, "") }, cmds: ["gcc -o sum sum.c", "./sum"] },
      },
      {
        id: "heapcmp", title: "Compare two heap blocks",
        text: `<code>heapcmp.c</code> allocates two blocks and prints their addresses. Add the line that says whether the second block sits at a higher or lower address, by comparing the pointers in the program.`,
        files: { "heapcmp.c": HEAPCMP_START },
        hint: `You can compare two pointers of the same type with <code>&gt;</code>.`,
        check: (sh, w) => {
          const r = w.run("heapcmp.c");
          if (!ok(r)) return false;
          const a = hexes(r.out);
          if (a.length !== 2) return false;
          const want = a[1] > a[0] ? "second is higher" : "second is lower";
          return r.out.includes(want) && count(r.out, /second is (higher|lower)/g) === 1;
        },
        solution: { files: { "heapcmp.c": HEAPCMP_SOL }, cmds: ["gcc -o heapcmp heapcmp.c", "./heapcmp"] },
      },
    ],
    notes: [
      H("Physical and virtual memory"),
      P(`There is physical memory (the real RAM) and virtual memory. Virtual memory is an abstraction: from the program's point of view it has the whole address range to itself, and that range is always bigger than the real capacity of the machine. The OS and the hardware translate each virtual address to a physical one when it is used.`),
      DIAGRAM("virtual-physical"),
      P(`Virtual memory is organised in the same way for most programs. In order of allocation, from low addresses upwards:`),
      LIST([
        `<b>Code</b>: the program's instructions.`,
        `<b>Static/global</b>: global variables and <code>static</code> variables.`,
        `<b>Heap</b>: memory requested while running with <code>malloc</code> and friends.`,
        `<b>Stack</b>: local variables, function arguments, return addresses and temporary storage.`,
      ]),
      P(`The stack sits at the top of the range and grows downwards, as the heap grows upwards towards it. The exact addresses differ between machines, runs and operating systems, but the picture is the same. When you print a pointer with <code>%p</code> you see the virtual address, never the physical one.`),
      NOTE(`Fetch, decode, execute: the CPU runs the program by repeatedly fetching the next instruction from code memory, decoding it and executing it. The <b>program counter</b> holds the address of the next instruction and moves along as the program runs.`),
      H("What is fixed and what changes"),
      LIST([
        `Code, and static/global data, are fixed when the program is built: the binary reserves space for every declared global and static variable. They do not grow or shrink while running.`,
        `The stack and heap change size at run time. The stack grows when a function is called and shrinks when it returns. The heap grows when you allocate and shrinks when you free.`,
      ]),
      NOTE(`<b>Correction:</b> the notes say that using dynamic arrays changes the memory layout of the static/global area at run time. It does not. A dynamic array is a block on the <b>heap</b>, and the static/global area keeps the same size for the whole run. Only the pointer variable that refers to the heap block lives in the static area, the stack or wherever it was declared.`),
      H("Where is each variable stored?"),
      P(`In C all variables local to a function, and its arguments, are on the stack. Globals and <code>static</code> variables are in the static area. Memory from <code>malloc</code> is on the heap. Try the notes' example, then the second one.`),
      REGIONS("regions", {
        code: C`
int a;
int main() {
    int b;
    int *p;
    p = malloc(40);
}
int doit(int c) {
    static int d;
}`.replace(/^\n/, ""),
        items: [
          { q: "a", a: "static", why: "Globals are fixed at compile time and live in static/global memory.", hint: "It is declared outside every function." },
          { q: "b", a: "stack", why: "Local variables live in the function's stack frame.", hint: "It is a local variable of main." },
          { q: "p", a: "stack", why: "The pointer variable p is a local, so it is on the stack. What it points at is another matter.", hint: "p itself is a local variable. Think about the pointer, not what it points to." },
          { q: "*p", a: "heap", why: "malloc gives memory from the heap, so the 40 bytes p points at are on the heap.", hint: "These bytes came from malloc." },
          { q: "c", a: "stack", why: "Function parameters live on the stack, in the callee's frame.", hint: "It is a parameter." },
          { q: "d", a: "static", why: "A static local keeps its value between calls, so it lives with the globals, not on the stack.", hint: "It is declared static." },
        ],
      }),
      REGIONS("regions2", {
        code: C`
int nums_global[10];

void foo() {
    int nums_local[10];
}

int main() {
    foo();
    int *other_nums = (int*)malloc(sizeof(int) * 10);
    free(other_nums);
    return 0;
}`.replace(/^\n/, ""),
        items: [
          { q: "nums_global", a: "static", why: "A global array is part of the static/global area, reserved when the program is built.", hint: "It is declared outside every function." },
          { q: "nums_local", a: "stack", why: "An ordinary local array is part of foo's stack frame and disappears when foo returns.", hint: "It is a local of foo and is not declared static." },
          { q: "other_nums", a: "stack", why: "The pointer variable is a local of main, so it is on the stack.", hint: "Ask about the pointer variable, not the memory it points to." },
          { q: "*other_nums", a: "heap", why: "The 40 bytes came from malloc, so they are on the heap.", hint: "These bytes came from malloc." },
        ],
      }),
      NOTE(`<b>Correction:</b> the notes' comment says <code>nums_local[10]</code> is static/global. It is not: it is a local array, so it lives on the <b>stack</b> in foo's frame. Only the global <code>nums_global</code> (and <code>static</code> locals) are in the static area.`),
      H("A little about C"),
      LIST([
        `C was created in the 1970s by Dennis Ritchie at Bell Labs. It is used for systems software (operating systems, embedded systems) and anything that needs direct hardware interaction.`,
        `There is no garbage collection. You decide when memory is allocated and when it is released.`,
        `Standards: C89 (also called ANSI C), C99, then the next standard that the notes call C1X (it was published as C11).`,
        `Arrays can be handled with pointers, created and initialised at their declaration, and measured with <code>sizeof</code>. Dynamic data structures are built with <code>malloc()</code>.`,
        `A string is an array of characters ending in a null byte. The <code>string.h</code> library gives you many functions to work with them.`,
      ]),
      P(`Every calculation in a C program relies on memory being organised correctly: the right values were copied into an area of memory, using the right addresses, at the right time. Most bugs in this course are one of those three going wrong.`),
      H("Pointers walk through memory"),
      CODE(C`
int *p = NULL;
int x[4];
p = x;
*(p + 0)   *(p + 1)   *(p + 2)   *(p + 3)    // the four elements
`),
      P(`Adding to a pointer moves it by whole elements, so <code>p + 1</code> is 4 bytes past <code>p</code> when <code>p</code> is an <code>int *</code>. The notes also record that <code>sizeof(void)</code> is 1. That is a GNU compiler extension, not standard C, and it is what makes arithmetic on a <code>void *</code> move one byte at a time.`),
      H("Allocated but uninitialised"),
      CODE(C`
void foo() {
    int x;               // allocated but uninitialised
    printf("%d\n", x);   // undefined behaviour
}`),
      NOTE(`<b>Correction:</b> reading an uninitialised local is <b>undefined behaviour</b>. It is not guaranteed to be garbage, to be zero or to be the same on each run, and the compiler is allowed to assume it never happens. The rules differ by area: globals and <code>static</code> variables are zero-initialised when the program starts, locals and <code>malloc</code> blocks are not initialised at all, and <code>calloc</code> clears its memory. Always give a local a value before you read it.`),
      QUIZ("m1-ptrsize", "On a 64-bit machine, how many bytes is a pointer to anything?", ["4", "8", "16", "It depends on what it points to"], 1, "An address is 64 bits on a 64-bit machine, so 8 bytes, whatever it points at. On a 32-bit machine pointers are 4 bytes."),
      QUIZ("m1-static", "Where does <code>static int d;</code> inside a function live?", ["On the stack, in the function's frame", "On the heap", "In the static/global area", "In the code area"], 2, "A static local keeps its value between calls, so it cannot be in a frame that is popped on return. It is stored with the globals, but its name is only visible inside the function."),
    ],
  });

  // ---------------------------------------------------------------- m2
  const nl = s => s.replace(/^\n/, "");

  const SIZES_DECLS = C`
#include <stdio.h>
#include <stddef.h>
#include <stdint.h>

struct Example { char a; int b; char c; };
struct Example1 { char a; char b; char c; };
struct Example2 { char a; char b; int c; };
struct Example3 { int a; double b; };
struct quoll { char name[20]; uint8_t age; };
struct quokka { char *name; struct quokka *quokka_father; struct quokka *quokka_mother; };
union number { int i; float f; double d; };
union mammal { struct quoll l; struct quokka a; };
`;
  const SIZES_START = nl(SIZES_DECLS) + C`
int main(void) {
    printf("Example: %zu\n", sizeof(struct Example));
    /* TODO: the other seven, then the two offsets */
    return 0;
}
`;
  const SIZES_SOL = nl(SIZES_DECLS) + C`
int main(void) {
    printf("Example: %zu\n", sizeof(struct Example));
    printf("Example1: %zu\n", sizeof(struct Example1));
    printf("Example2: %zu\n", sizeof(struct Example2));
    printf("Example3: %zu\n", sizeof(struct Example3));
    printf("quoll: %zu\n", sizeof(struct quoll));
    printf("quokka: %zu\n", sizeof(struct quokka));
    printf("number: %zu\n", sizeof(union number));
    printf("mammal: %zu\n", sizeof(union mammal));
    printf("offset Example.b: %zu\n", offsetof(struct Example, b));
    printf("offset Example2.c: %zu\n", offsetof(struct Example2, c));
    return 0;
}
`;
  const SIZES_OUT = "Example: 12\nExample1: 3\nExample2: 8\nExample3: 16\nquoll: 21\nquokka: 24\nnumber: 8\nmammal: 24\noffset Example.b: 4\noffset Example2.c: 4\n";

  add({
    id: "m2", slug: "structs", title: "Structs, unions, enums and typedef", ref: "Tutorial 4, Lecture 3",
    brief: [
      P(`A <b>struct</b> groups values of different types into one block whose size is fixed when the program is compiled. Access a member with <code>.</code>, or with <code>-&gt;</code> when you hold a pointer. A <b>union</b> stores its members on top of each other, so its size is that of its largest member. An <b>enum</b> is a list of names for integers, and <code>typedef</code> gives a type a shorter name.`),
      P(`The compiler pads structs so that each member sits at a suitable address. That is why <code>sizeof</code> of a struct is often larger than the sum of its members, and why the order of members matters.`),
      DIAGRAM("struct-union-layout"),
      CODE(C`
struct coordinate { int x; int y; };

struct coordinate point = { .x = 0, .y = 0 };
struct coordinate *point_ptr = &point;
point_ptr->x = 5;          // same as (*point_ptr).x = 5;`),
    ],
    missions: [
      {
        id: "point", title: "Designated initialiser and arrow",
        text: `<code>point.c</code> reads two ints. Build a <code>struct coordinate</code> from them with a <b>designated initialiser</b>, take its address, and print <code>x y</code> through the pointer with <code>-&gt;</code>.`,
        files: { "point.c": nl(C`
#include <stdio.h>

struct coordinate {
    int x;
    int y;
};

int main(void) {
    int a, b;
    if (scanf("%d %d", &a, &b) != 2) {
        return 1;
    }
    /* TODO: struct, designated initialiser, pointer, print with -> */
    return 0;
}
`) },
        hint: `Write <code>{ .x = a, .y = b }</code> and use the pointer in the <code>printf</code>.`,
        check: (sh, w) => {
          const src = w.read("point.c") || "";
          return prints(w.run("point.c", { stdin: "3 4\n" }), "3 4\n") && prints(w.run("point.c", { stdin: "-7 12\n" }), "-7 12\n") && /\.x\s*=/.test(src) && /->/.test(src);
        },
        solution: { files: { "point.c": nl(C`
#include <stdio.h>

struct coordinate {
    int x;
    int y;
};

int main(void) {
    int a, b;
    if (scanf("%d %d", &a, &b) != 2) {
        return 1;
    }
    struct coordinate point = { .x = a, .y = b };
    struct coordinate *point_ptr = &point;
    printf("%d %d\n", point_ptr->x, point_ptr->y);
    return 0;
}
`) }, cmds: ["gcc -o point point.c", "echo 3 4 | ./point"] },
      },
      {
        id: "sizes", title: "Measure the structs",
        text: `<code>sizes.c</code> declares the notes' structs and unions but prints only one size. Print all eight sizes and the two <code>offsetof</code> values, in the order the TODO lists, using the labels already shown. Then compare each number with your own prediction.`,
        files: { "sizes.c": SIZES_START },
        hint: `<code>printf("quoll: %zu\\n", sizeof(struct quoll));</code>, and <code>offsetof(struct Example, b)</code> needs <code>&lt;stddef.h&gt;</code> (already included).`,
        check: (sh, w) => prints(w.run("sizes.c"), SIZES_OUT) && count(w.read("sizes.c"), /sizeof\s*\(/g) >= 8 && /offsetof\s*\(/.test(w.read("sizes.c")),
        solution: { files: { "sizes.c": SIZES_SOL }, cmds: ["gcc -o sizes sizes.c", "./sizes"] },
      },
      {
        id: "reorder", title: "Reorder to save space",
        text: `<code>waste.c</code> prints the size of a struct that is full of padding. Reorder the members, without removing or changing any, so the program prints <code>16</code> instead of the current size.`,
        files: { "waste.c": nl(C`
#include <stdio.h>

struct waste {
    char a;
    double b;
    char c;
    int d;
    char e;
};

int main(void) {
    printf("%zu\n", sizeof(struct waste));
    return 0;
}
`) },
        hint: `Put the largest members first so that nothing is left waiting for alignment.`,
        check: (sh, w) => {
          const src = w.read("waste.c") || "";
          return prints(w.run("waste.c"), "16\n") && ["char a;", "double b;", "char c;", "int d;", "char e;"].every(f => src.includes(f));
        },
        solution: { files: { "waste.c": nl(C`
#include <stdio.h>

struct waste {
    double b;
    int d;
    char a;
    char c;
    char e;
};

int main(void) {
    printf("%zu\n", sizeof(struct waste));
    return 0;
}
`) }, cmds: ["gcc -o waste waste.c", "./waste"] },
      },
      {
        id: "byvalue", title: "Change the caller's struct",
        text: `<code>date.c</code> tries to set the year inside a function, but structs are passed by copy, so the caller still prints 2025. Change the function so the caller's struct is updated and the output is <code>year after: 2026</code>.`,
        files: { "date.c": nl(C`
#include <stdio.h>

struct Date {
    int day;
    int month;
    int year;
};

void set_year(struct Date date, int year) {
    date.year = year;
}

int main(void) {
    struct Date today = {16, 3, 2025};
    printf("year before: %d\n", today.year);
    set_year(today, 2026);
    printf("year after: %d\n", today.year);
    return 0;
}
`) },
        hint: `Pass the address, take a <code>struct Date *</code> and write through it with <code>-&gt;</code>.`,
        check: (sh, w) => {
          const src = w.read("date.c") || "";
          return prints(w.run("date.c"), "year before: 2025\nyear after: 2026\n") && /->/.test(src) && /struct\s+Date\s*\*/.test(src);
        },
        solution: { files: { "date.c": nl(C`
#include <stdio.h>

struct Date {
    int day;
    int month;
    int year;
};

void set_year(struct Date *date, int year) {
    date->year = year;
}

int main(void) {
    struct Date today = {16, 3, 2025};
    printf("year before: %d\n", today.year);
    set_year(&today, 2026);
    printf("year after: %d\n", today.year);
    return 0;
}
`) }, cmds: ["gcc -o date date.c", "./date"] },
      },
      {
        id: "enum", title: "Print an enum by name",
        text: `Printing an enum gives its number, not its name. Finish <code>colour_name</code> in <code>colour.c</code> with a <code>switch</code> so every colour prints its name and anything else prints <code>unknown</code>. Remember that <code>blue</code> is 512 and <code>black</code> is -20.`,
        files: { "colour.c": nl(C`
#include <stdio.h>

enum colour { red, purple, pink, green, blue = 512, black = -20 };

const char *colour_name(enum colour c) {
    switch (c) {
        case red: return "red";
        default: return "unknown";
    }
}

int main(void) {
    int n;
    while (scanf("%d", &n) == 1) {
        printf("%d is %s\n", n, colour_name((enum colour)n));
    }
    return 0;
}
`) },
        check: (sh, w) => prints(w.run("colour.c", { stdin: "0 1 2 3 512 -20 7\n" }), "0 is red\n1 is purple\n2 is pink\n3 is green\n512 is blue\n-20 is black\n7 is unknown\n"),
        solution: { files: { "colour.c": nl(C`
#include <stdio.h>

enum colour { red, purple, pink, green, blue = 512, black = -20 };

const char *colour_name(enum colour c) {
    switch (c) {
        case red: return "red";
        case purple: return "purple";
        case pink: return "pink";
        case green: return "green";
        case blue: return "blue";
        case black: return "black";
        default: return "unknown";
    }
}

int main(void) {
    int n;
    while (scanf("%d", &n) == 1) {
        printf("%d is %s\n", n, colour_name((enum colour)n));
    }
    return 0;
}
`) }, cmds: ["gcc -o colour colour.c", "echo 0 1 2 3 512 -20 7 | ./colour"] },
      },
      {
        id: "tagged", title: "A tagged union",
        text: `A union does not remember which member is valid, so programs store a tag beside it. Complete <code>print_number</code> in <code>number.c</code> so an int prints as <code>int 7</code> and a float as <code>float 2.50</code>.`,
        files: { "number.c": nl(C`
#include <stdio.h>

enum kind { KIND_INT, KIND_FLOAT };

typedef union {
    int i;
    float f;
} Value;

typedef struct {
    enum kind kind;
    Value u;
} Number;

void print_number(Number n) {
    /* TODO: look at n.kind and print the member that is valid */
}

int main(void) {
    Number a;
    a.kind = KIND_INT;
    a.u.i = 7;
    Number b;
    b.kind = KIND_FLOAT;
    b.u.f = 2.5f;
    print_number(a);
    print_number(b);
    return 0;
}
`) },
        check: (sh, w) => prints(w.run("number.c"), "int 7\nfloat 2.50\n"),
        solution: { files: { "number.c": nl(C`
#include <stdio.h>

enum kind { KIND_INT, KIND_FLOAT };

typedef union {
    int i;
    float f;
} Value;

typedef struct {
    enum kind kind;
    Value u;
} Number;

void print_number(Number n) {
    if (n.kind == KIND_INT) {
        printf("int %d\n", n.u.i);
    } else {
        printf("float %.2f\n", n.u.f);
    }
}

int main(void) {
    Number a;
    a.kind = KIND_INT;
    a.u.i = 7;
    Number b;
    b.kind = KIND_FLOAT;
    b.u.f = 2.5f;
    print_number(a);
    print_number(b);
    return 0;
}
`) }, cmds: ["gcc -o number number.c", "./number"] },
      },
      {
        id: "team", title: "An array of structs",
        text: `<code>team.c</code> reads three batters (first name, last name, score) into an array of structs. Print each as <code>1. D. Bradman: 99</code>: position, first initial, last name, score.`,
        files: { "team.c": nl(C`
#include <stdio.h>

struct cricketer {
    char first_name[100];
    char last_name[100];
    int score;
};

int main(void) {
    struct cricketer team[3];
    for (int i = 0; i < 3; i++) {
        scanf("%s %s %d", team[i].first_name, team[i].last_name, &team[i].score);
    }
    /* TODO: print the team */
    return 0;
}
`) },
        check: (sh, w) => prints(w.run("team.c", { stdin: "Don Bradman 99\nSteve Smith 45\nAlyssa Healy 70\n" }), "1. D. Bradman: 99\n2. S. Smith: 45\n3. A. Healy: 70\n") && prints(w.run("team.c", { stdin: "Ellyse Perry 12\nMeg Lanning 100\nAlan Border 0\n" }), "1. E. Perry: 12\n2. M. Lanning: 100\n3. A. Border: 0\n"),
        solution: { files: { "team.c": nl(C`
#include <stdio.h>

struct cricketer {
    char first_name[100];
    char last_name[100];
    int score;
};

int main(void) {
    struct cricketer team[3];
    for (int i = 0; i < 3; i++) {
        scanf("%s %s %d", team[i].first_name, team[i].last_name, &team[i].score);
    }
    for (int j = 0; j < 3; j++) {
        printf("%d. %c. %s: %d\n", j + 1, team[j].first_name[0], team[j].last_name, team[j].score);
    }
    return 0;
}
`) }, cmds: ["gcc -o team team.c", "printf 'Don Bradman 99\\nSteve Smith 45\\nAlyssa Healy 70\\n' | ./team"] },
      },
    ],
    notes: [
      H("Structs"),
      P(`A struct lets you hold a collection of items of different types. It is a new type whose size is constant and fixed when the program is compiled.`),
      CODE(C`
struct coordinate {
    int x;
    int y;
};

struct coordinate point;               // method 1: set the members one by one
point.x = 0;
point.y = 0;
printf("%d %d\n", point.x, point.y);

struct coordinate point = { 0, 0 };            // method 2: in declaration order
struct coordinate point = { .x = 0, .y = 0 };  // method 3: designated initialiser

struct coordinate *point_ptr = &point;   // a pointer to a struct
(*point_ptr).x;                           // access through the pointer, method 1
point_ptr->x;                             // method 2: the arrow operator`),
      P(`Always write a semicolon after the closing brace of a struct definition. You can also declare variables in the same statement, and give them initial values:`),
      CODE(C`
enum day_num { day_undef, Mon, Tue, Wed };
enum month_name { Jan = 1, Feb, Mar };

struct date {
    enum day_num day_name;
    int day;
    enum month_name month;
    int year;
} Big_day = { Mon, 7, Jan, 1980 };

struct date moonlanding;                                  // uninitialised
struct date deadline = { day_undef, 1, Jan, 2000 };       // initialised
struct date *completion;                                  // a pointer to one`),
      NOTE(`<b>Correction:</b> the notes say you only use a semicolon at the end of a struct "when initialising a variable". The semicolon after the closing brace is always required, because the definition is a declaration. The members inside the braces each end with a semicolon too.`),
      H("What can go inside a struct"),
      P(`The compiler must know the size of a struct, so a struct cannot contain a struct it cannot size, including itself. A pointer is always the same size (8 bytes on a 64-bit machine), so a struct can contain a <b>pointer</b> to a struct of its own type, or to any array whose length is not known at compile time.`),
      CODE(C`
struct bad_node {
    int value;
    struct bad_node next;       // invalid: it would have to contain itself
};

struct good_node {
    int value;
    struct good_node *next;     // valid: a pointer is 8 bytes
};`),
      NOTE(`<b>Correction:</b> the notes wrote <code>struct * good_node next</code>, which is not valid C. The correct form is <code>struct good_node *next;</code>. Also, "no arrays of non-constant size" is slightly too strong: C99 allows one <i>flexible array member</i> (<code>int data[];</code>) as the last member, but you cannot put a variable-length array in a struct, and the struct itself still has a fixed size.`),
      H("Unions"),
      P(`A union is a special kind of struct whose members share the same memory. Its size is the size of its largest member. Only one member holds a meaningful value at a time: writing one member overwrites the others.`),
      CODE(C`
union number {
    int i;
    float f;
    double d;
};

union number n;
n.i = 10;        // now n.f and n.d are not meaningful
n.f = 10.05;     // n.i is no longer 10
n.d = 12.02;     // n.i and n.f are now pieces of this double`),
      NOTE(`<b>Correction:</b> the notes say the other members "hold garbage". More precisely, they hold the same bytes reinterpreted as another type: reading <code>n.i</code> after writing <code>n.f</code> gives the bit pattern of the float as an int. It is allowed in C (not in C++), but the result is rarely useful. <code>sizeof(union number)</code> is 8 because <code>double</code> is the largest member.`),
      P(`Sizes of the basic types do not depend on whether the machine is 32 or 64 bit, except <code>long</code> (8 bytes on 64-bit Linux, 4 bytes on 32-bit) and pointers (8 bytes on 64-bit, 4 bytes on 32-bit). The size of an <code>int</code> is 4 bytes on both.`),
      H("Sizes of structs and unions"),
      CODE(C`
struct quoll {
    char name[20];
    uint8_t age;
};                                    // 20 + 1 = 21 bytes, alignment 1

struct quokka {
    char *name;
    struct quokka *quokka_father;
    struct quokka *quokka_mother;
};                                    // 8 + 8 + 8 = 24 bytes, alignment 8

union mammal {
    struct quoll l;
    struct quokka a;
};                                    // the larger member: 24 bytes`),
      NOTE(`<b>Correction:</b> the notes say the union is "22 bytes and 3 bytes" and then guess 24. The two member sizes are <b>21</b> (quoll) and <b>24</b> (quokka). The union is as large as its largest member, 24, and that is already a multiple of the union's alignment (8, because of the pointers), so there is no extra padding. Run the <code>sizes</code> mission to see 21, 24 and 24 on the simulator.`),
      H("Memory alignment and padding"),
      LIST([
        `C pads a struct so each member sits at an address that is a multiple of its own size, and so the total size is a multiple of the largest member's alignment (4 for int, 8 for double or pointers).`,
        `The address of a struct variable is the address of its first member.`,
        `Alignment depends on the architecture. Compilers have extensions (for example <code>__attribute__((packed))</code>) to remove padding when you need an exact layout.`,
        `Unions help when you want several variants of a structure without paying for all of them at once.`,
        `Reordering members, largest first, often removes padding.`,
      ]),
      CODE(C`
struct Example  { char a; int b; char c; };    // a, 3 pad, b, c, 3 pad  = 12
struct Example1 { char a; char b; char c; };   // 3 bytes, alignment 1    = 3
struct Example2 { char a; char b; int c; };    // a, b, 2 pad, c          = 8
struct Example3 { int a; double b; };          // a, 4 pad, b             = 16`),
      P(`The notes' comments on these ended with question marks. The answers are 12, 3, 8 and 16. Step through each one, then try your own predictions with the widget.`),
      PADDING("padding", { structs: [
        { name: "struct Example", decl: "struct Example {\n    char a;\n    int b;\n    char c;\n};", fields: [{ n: "char a", size: 1, align: 1 }, { n: "int b", size: 4, align: 4 }, { n: "char c", size: 1, align: 1 }] },
        { name: "struct Example1", decl: "struct Example1 {\n    char a;\n    char b;\n    char c;\n};", fields: [{ n: "char a", size: 1, align: 1 }, { n: "char b", size: 1, align: 1 }, { n: "char c", size: 1, align: 1 }] },
        { name: "struct Example2", decl: "struct Example2 {\n    char a;\n    char b;\n    int c;\n};", fields: [{ n: "char a", size: 1, align: 1 }, { n: "char b", size: 1, align: 1 }, { n: "int c", size: 4, align: 4 }] },
        { name: "struct Example3", decl: "struct Example3 {\n    int a;\n    double b;\n};", fields: [{ n: "int a", size: 4, align: 4 }, { n: "double b", size: 8, align: 8 }] },
        { name: "struct waste", decl: "struct waste {\n    char a;\n    double b;\n    char c;\n    int d;\n    char e;\n};", fields: [{ n: "char a", size: 1, align: 1 }, { n: "double b", size: 8, align: 8 }, { n: "char c", size: 1, align: 1 }, { n: "int d", size: 4, align: 4 }, { n: "char e", size: 1, align: 1 }] },
        { name: "struct quoll", decl: "struct quoll {\n    char name[20];\n    uint8_t age;\n};", fields: [{ n: "char name[20]", size: 20, align: 1 }, { n: "uint8_t age", size: 1, align: 1 }] },
        { name: "struct quokka", decl: "struct quokka {\n    char* name;\n    struct quokka* quokka_father;\n    struct quokka* quokka_mother;\n};", fields: [{ n: "char* name", size: 8, align: 8 }, { n: "quokka* father", size: 8, align: 8 }, { n: "quokka* mother", size: 8, align: 8 }] },
        { name: "union number", union: true, decl: "union number {\n    int i;\n    float f;\n    double d;\n};", fields: [{ n: "int i", size: 4, align: 4 }, { n: "float f", size: 4, align: 4 }, { n: "double d", size: 8, align: 8 }] },
        { name: "union mammal", union: true, decl: "union mammal {\n    struct quoll l;\n    struct quokka a;\n};", fields: [{ n: "struct quoll", size: 21, align: 1 }, { n: "struct quokka", size: 24, align: 8 }] },
      ] }),
      H("Enums"),
      CODE(C`
enum colour {
    red, purple, pink, green, blue = 512, black = -20
};

enum colour my_colour = green;      // valid: a variable of type enum colour
enum val = pink;                    // NOT valid: the type name is missing`),
      NOTE(`<b>Correction:</b> the notes say "red is assigned 1, purple 2, and so on". Constants count from <b>0</b> unless you give one a value, so red is 0, purple 1, pink 2, green 3, and then the explicit values 512 (blue) and -20 (black). An enum is just a set of names for integers, it never stores strings, and printing one with <code>%d</code> shows the number. To print the name, write a function with a <code>switch</code>, as in the <code>colour</code> mission. <code>enum val = pink;</code> in the notes also lacks a type: it must be <code>enum colour val = pink;</code>.`),
      H("typedef and valid initialisations"),
      P(`<code>typedef</code> gives an existing type a new name, so you can drop the <code>struct</code> or <code>union</code> keyword.`),
      CODE(C`
typedef union {
    int i;
    float f;
} Value;

typedef struct {
    int x;
    int y;
} Point;

Value v = {1.5};     // compiles: initialises the FIRST member, i, with 1.5
Point p = {0};       // compiles: x is 0 and every other member is zeroed too`),
      P(`With <code>Value v = {1.5};</code> the 1.5 is converted to an int, so <code>v.i</code> is 1. Reading <code>v.f</code> then reinterprets the bits of the integer 1, which is a tiny number that prints as <code>0.000000</code>. The notes saw "Integer value: 1, Float value: 0.000000".`),
      NOTE(`<b>Correction:</b> the notes explain <code>Point p = {0}</code> as "the same value assigned to both as they are the same type". That is not why. When an initialiser lists fewer values than there are members, the first gets the value and <b>all the remaining members are zero-initialised</b>, whatever their types. The same rule gives <code>0</code> for numbers and <code>NULL</code> for pointers.`),
      H("Copying strings into structs"),
      CODE(C`
struct item {
    char barcode[6];
    const char *name;
    float price;
};

float items_sum(struct item *items, int n) {
    float sum = 0;
    for (int i = 0; i < n; i++) {
        sum += items[i].price;
    }
    return sum;
}

int main(void) {
    struct item items[2];
    strncpy(items[0].barcode, "DFH291", 6);
    items[0].name = "Big Tuna";
    items[0].price = 1.25;
    strncpy(items[1].barcode, "FGD135", 6);
    items[1].name = "Tin can";
    items[1].price = 3.50;
    printf("sum: %.2f\n", items_sum(items, 2));     // sum: 4.75
    return 0;
}`),
      P(`<code>strncpy</code> copies up to the given number of bytes. The string "DFH291" is 6 characters plus the terminating null, 7 bytes, but the field has room for 6, so only the characters are stored and the barcode is <b>not</b> a null-terminated string. That is fine as long as you always know it is exactly 6 characters long (print it with <code>%.6s</code>); otherwise printing it can run past the field.`),
      NOTE(`<b>Correction:</b> the notes say this risks "memory leaks or overflows". A missing terminator causes an <b>overread</b> (and an overflow if you later copy it into a smaller buffer), not a leak. A leak is a heap block that is never freed. The unix command <code>strings</code> shows the C strings embedded in a compiled binary, such as "Big Tuna".`),
      P(`If you hold a pointer to a struct, you must use <code>-&gt;</code> to reach its fields. A reminder on pointer levels: <code>int *p1</code> is a pointer to an int, <code>int **p2</code> a pointer to a pointer to an int, and <code>int ***p3</code> one more level.`),
      H("Passing structs"),
      P(`A struct is passed to a function by <b>copy</b>, like every other argument. Changes inside the function are visible only there. To change the caller's struct, pass a pointer and use <code>-&gt;</code>. To pass a struct that must not be changed, make the parameter <code>const</code>.`),
      STEP("passByCopy", () => TRACES.passByCopy()),
      CODE(C`
void function(struct Date date) { date.year = 2026; }

struct Date today = {16, 3, 2025};
function(today);
// today.year is still 2025

void function(const struct Date date);     // the copy cannot be modified either
void function(struct Date *date);          // pass the address to change the original`),
      WARN(`Never return the address of a local struct. <code>struct Date *f() { struct Date date; ...; return &amp;date; }</code> hands the caller a pointer into a frame that has just been popped. Using it is undefined behaviour and usually a segmentation fault. Return the struct by value, or allocate it on the heap with <code>malloc</code>.`),
      H("Const"),
      P(`<code>const</code> prevents a value from being modified. It protects the data a pointer points at (<code>const char *p</code>) or the pointer itself (<code>char * const p</code>), depending on which side of the <code>*</code> it appears.`),
      H("Design recommendations"),
      LIST([
        `Use structs within structs to build larger records.`,
        `Use enums within structs for fields that take one of a fixed set of values.`,
        `Use structs in arrays for collections (such as <code>struct cricketer team[11]</code>).`,
        `Use arrays within structs for fixed-size text, like <code>char name[20]</code>.`,
        `If a struct needs dynamic elements, hold a pointer and allocate it with <code>malloc</code>. You will free the pointer yourself.`,
      ]),
      QUIZ("m2-example2", "What is <code>sizeof(struct Example2)</code>: a char, a char, then an int?", ["6", "8", "12", "4"], 1, "The two chars take bytes 0 and 1. The int must start at a multiple of 4, so two bytes of padding follow, then the int fills bytes 4 to 7. The total is 8, a multiple of the largest member's alignment."),
      QUIZ("m2-mammal", "What is <code>sizeof(union mammal)</code> if it holds a <code>struct quoll</code> (21 bytes) or a <code>struct quokka</code> (3 pointers)?", ["21", "24", "45", "29"], 1, "A union is as large as its largest member, and the quokka is 3 * 8 = 24 bytes. The size is also rounded to the union's alignment (8), and 24 already is."),
      QUIZ("m2-value", "After <code>typedef union { int i; float f; } Value; Value v = {1.5};</code> what is <code>v.i</code>?", ["0", "1", "1.5", "It does not compile"], 1, "An initialiser with no designator sets the first member, i. The double 1.5 is converted to an int, which truncates to 1."),
    ],
  });

  // ---------------------------------------------------------------- m3
  const FRAMES_START = nl(C`
#include <stdio.h>

void inner(const int *outer_x) {
    int y = 2;
    printf("outer: %p\n", (const void *)outer_x);
    printf("inner: %p\n", (const void *)&y);
    /* TODO: print "stack grows down" if y is at a lower address than *outer_x, else "stack grows up" */
}

void outer(void) {
    int x = 1;
    inner(&x);
}

int main(void) {
    outer();
    return 0;
}
`);
  const FRAMES_SOL = nl(C`
#include <stdio.h>

void inner(const int *outer_x) {
    int y = 2;
    printf("outer: %p\n", (const void *)outer_x);
    printf("inner: %p\n", (const void *)&y);
    if ((const void *)&y < (const void *)outer_x) {
        printf("stack grows down\n");
    } else {
        printf("stack grows up\n");
    }
}

void outer(void) {
    int x = 1;
    inner(&x);
}

int main(void) {
    outer();
    return 0;
}
`);

  const CRASH_C = nl(C`
#include <stdio.h>

int sum_to(int n) {
    return n + sum_to(n - 1);
}

int main(void) {
    int total = sum_to(5);
    printf("%d\n", total);
    return 0;
}
`);

  const GDBFACT_C = nl(C`
#include <stdio.h>

int factorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main(void) {
    int result = factorial(4);
    printf("%d\n", result);
    return 0;
}
`);

  add({
    id: "m3", slug: "stack", title: "The call stack and GDB", ref: "Lecture 4",
    brief: [
      P(`Calling a function sets aside a <b>stack frame</b> for it. The frame holds three things: the parameters, the local variables and the <b>return address</b>. Frames pile up as functions call each other. Only the top one is active, and it is popped when its function returns.`),
      P(`Local variables exist only while their frame does. That explains two classic bugs: returning a pointer to a local, and recursion with no base case, which keeps pushing frames until the stack runs out and the program crashes with a segmentation fault.`),
      P(`<b>GDB</b>, the GNU debugger, lets you stop a program and look at its stack. Compile with <code>-g</code>, then <code>gdb ./program</code>.`),
      DIAGRAM("stack-frames"),
      CODE(C`
$ gcc -g crash.c -o crash
$ gdb ./crash
(gdb) run
(gdb) bt`, "sh"),
    ],
    missions: [
      {
        id: "grows", title: "Which way does the stack grow?",
        text: `<code>frames.c</code> prints the address of a local in <code>outer</code> and a local in the function it calls. Add the lines that compare them and print <code>stack grows down</code> or <code>stack grows up</code> based on the two real addresses.`,
        files: { "frames.c": FRAMES_START },
        hint: `A deeper call has its frame at a lower address if the stack grows down. Compare the two pointers in the program.`,
        check: (sh, w) => {
          const r = w.run("frames.c");
          if (!ok(r)) return false;
          const a = hexes(r.out);
          if (a.length !== 2) return false;
          const want = a[1] < a[0] ? "stack grows down" : "stack grows up";
          return r.out.includes(want) && count(r.out, /stack grows (up|down)/g) === 1;
        },
        solution: { files: { "frames.c": FRAMES_SOL }, cmds: ["gcc -o frames frames.c", "./frames"] },
      },
      {
        id: "factorial", title: "Write recursive factorial",
        text: `Complete <code>factorial</code> in <code>fact.c</code> recursively. Each call gets its own frame holding its own <code>n</code>. The program reads <code>n</code> and prints <code>n! = result</code>.`,
        files: { "fact.c": nl(C`
#include <stdio.h>

int factorial(int n) {
    /* TODO: base case, then n * factorial(n - 1) */
    return 0;
}

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) {
        return 1;
    }
    printf("%d! = %d\n", n, factorial(n));
    return 0;
}
`) },
        check: (sh, w) => {
          const src = w.read("fact.c") || "";
          return [["0", "0! = 1\n"], ["1", "1! = 1\n"], ["5", "5! = 120\n"], ["10", "10! = 3628800\n"]].every(([i, o]) => prints(w.run("fact.c", { stdin: i + "\n" }), o)) && count(src, /factorial\s*\(/g) >= 3;
        },
        solution: { files: { "fact.c": nl(C`
#include <stdio.h>

int factorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) {
        return 1;
    }
    printf("%d! = %d\n", n, factorial(n));
    return 0;
}
`) }, cmds: ["gcc -o fact fact.c", "echo 5 | ./fact"] },
      },
      {
        id: "runaway", title: "Stop the runaway recursion",
        text: `<code>runaway.c</code> should count down <code>3 2 1</code> and print <code>liftoff</code>, but it never stops, pushes frames until the stack is used up and crashes. Run it to see, then add the missing base case.`,
        files: { "runaway.c": nl(C`
#include <stdio.h>

void count_down(int n) {
    printf("%d\n", n);
    count_down(n - 1);
}

int main(void) {
    count_down(3);
    printf("liftoff\n");
    return 0;
}
`) },
        hint: `Decide when the recursion should stop and <code>return</code> before printing or calling again.`,
        check: (sh, w) => prints(w.run("runaway.c"), "3\n2\n1\nliftoff\n"),
        solution: { files: { "runaway.c": nl(C`
#include <stdio.h>

void count_down(int n) {
    if (n == 0) {
        return;
    }
    printf("%d\n", n);
    count_down(n - 1);
}

int main(void) {
    count_down(3);
    printf("liftoff\n");
    return 0;
}
`) }, cmds: ["gcc -o runaway runaway.c", "./runaway"] },
      },
      {
        id: "dangling", title: "Fix the dangling pointer",
        text: `<code>dangling.c</code> returns <code>&amp;date</code>, the address of a local, so <code>main</code> reads a dead frame. Fix it so it prints <code>day: 12</code>, <code>month: 2</code>, <code>year: 2026</code> reliably, either by returning the struct by value or by putting it on the heap.`,
        files: { "dangling.c": nl(C`
#include <stdio.h>

struct Date {
    int day;
    int month;
    int year;
};

struct Date *make_date(void) {
    struct Date date;
    date.day = 12;
    date.month = 2;
    date.year = 2026;
    return &date;
}

int main(void) {
    struct Date *today = make_date();
    printf("day: %d\n", today->day);
    printf("month: %d\n", today->month);
    printf("year: %d\n", today->year);
    return 0;
}
`) },
        hint: `Return <code>struct Date</code> instead of a pointer and change <code>main</code> to match. A <code>malloc</code>ed struct also works.`,
        check: (sh, w) => prints(w.run("dangling.c"), "day: 12\nmonth: 2\nyear: 2026\n") && !/return\s*&\s*date/.test(w.read("dangling.c") || ""),
        solution: { files: { "dangling.c": nl(C`
#include <stdio.h>

struct Date {
    int day;
    int month;
    int year;
};

struct Date make_date(void) {
    struct Date date;
    date.day = 12;
    date.month = 2;
    date.year = 2026;
    return date;
}

int main(void) {
    struct Date today = make_date();
    printf("day: %d\n", today.day);
    printf("month: %d\n", today.month);
    printf("year: %d\n", today.year);
    return 0;
}
`) }, cmds: ["gcc -o dangling dangling.c", "./dangling"] },
      },
      {
        id: "gdbframes", title: "Count frames in GDB",
        text: `<code>gdbfact.c</code> computes <code>factorial(4)</code>. Build it with <code>gcc -g</code>, start <code>gdb ./gdbfact</code>, set a breakpoint on the line <code>return 1;</code> (line 5) with <code>b 5</code>, <code>run</code> and look at <code>bt</code>. Record in <code>frames.txt</code> how many <code>factorial</code> frames are on the stack at that point, and the value of <code>n</code> in the frame that called the top one.`,
        files: {
          "gdbfact.c": GDBFACT_C,
          "frames.txt": "frames:\nn_in_caller:\n",
        },
        hint: `Each <code>#</code> line of <code>bt</code> is one frame, and <code>main</code> is the bottom one. <code>frame 1</code> then <code>info locals</code> or <code>print n</code> shows the caller.`,
        check: (sh, w) => w.ran(/^gcc\b.*\s-g\b/) && w.ran(/^gdb\b/) && sameFields(w.read("frames.txt"), { frames: "4", n_in_caller: "2" }),
        solution: { files: { "frames.txt": "frames: 4\nn_in_caller: 2\n" }, cmds: ["gcc -g gdbfact.c -o gdbfact", "gdb ./gdbfact"] },
      },
      {
        id: "gdbcrash", title: "Find a crash with GDB",
        text: `<code>crash.c</code> crashes. Compile it with <code>-g</code>, <code>run</code> it under <code>gdb</code> and read the backtrace with <code>bt</code>. Fill in <code>crash.txt</code>: the <code>function</code> whose frame repeats, the <code>caller_line</code> in <code>main</code> that started it, and the value of <code>first_n</code> in the oldest <code>sum_to</code> frame. Do not edit <code>crash.c</code>.`,
        files: {
          "crash.c": CRASH_C,
          "crash.txt": "function:\ncaller_line:\nfirst_n:\n",
        },
        hint: `The backtrace is long. Look at the very bottom, next to <code>main</code>.`,
        check: (sh, w) => w.ran(/^gcc\b.*\s-g\b/) && w.ran(/^gdb\b/) && sameFields(w.read("crash.txt"), { function: "sum_to", caller_line: "8", first_n: "5" }) && w.read("crash.c") === CRASH_C,
        solution: { files: { "crash.txt": "function: sum_to\ncaller_line: 8\nfirst_n: 5\n" }, cmds: ["gcc -g crash.c -o crash", "gdb ./crash"] },
      },
    ],
    notes: [
      H("Memory areas and layout"),
      LIST([
        `<b>Stack</b>: local variables, function arguments, return addresses and temporary storage.`,
        `<b>Heap</b>: dynamically allocated memory.`,
        `<b>Global/static</b>: global variables and static variables.`,
        `<b>Code</b>: the program's instructions.`,
      ]),
      P(`When the program is compiled, the binary reserves space for the global/static variables and holds the code. The stack and heap change in length at run time. In C, all variables local to a function, and the function's arguments, are stored on the stack.`),
      DIAGRAM("process-layout"),
      H("What a function call does"),
      P(`To call a function the code does the following.`),
      LIST([
        `Push the arguments onto the stack.`,
        `Push the return address onto the stack.`,
        `Jump to the function's code.`,
        `Move the stack pointer to make space for the local variables.`,
        `Execute the code.`,
        `Pop the local variables and arguments off the stack.`,
        `Push the return result.`,
        `Jump to the return address.`,
      ]),
      NOTE(`The order above is the notes' summary. Real calling conventions vary: on x86-64 Linux the first few arguments travel in registers and the result comes back in a register, and the stack pointer moves <b>down</b> as frames are pushed. The shape is the same: arguments, return address, locals, then the reverse on return.`),
      H("The call stack"),
      P(`The call stack lives in the stack area of memory. Each chunk reserved for a call is a <b>stack frame</b> (or function frame).`),
      LIST([
        `More than one frame can be open at a time. If <code>main()</code> calls <code>move()</code>, which calls <code>direction()</code>, all three have open frames.`,
        `Even so, only one frame is active at any moment: only one function is ever executing. There is no simultaneous execution.`,
        `The frame for the most recently called function is on the top of the stack. A new call pushes a new frame, which becomes the active one.`,
        `When a function finishes, its frame is popped and the frame below becomes active again. A frame is removed only when its function returns.`,
        `A frame keeps track of three things only: the parameters, the local variables and the return address.`,
      ]),
      P(`Step through the notes' factorial example and watch the frames pile up and unwind.`),
      STEP("factorial", () => TRACES.factorial()),
      NOTE(`A function that returns <code>void</code> does not produce a result value, so nothing is handed back. The notes say such functions "push some garbage". The slot may be left unused or untouched, so you can see leftover bytes in it. Never read it.`),
      NOTE(`<code>malloc</code> blocks are not on the stack. They go on the heap, so they outlive the frame that asked for them. Only the pointer to them, if it is a local, is in the frame.`),
      DIAGRAM("gdb-frame"),
      H("Stack overflow and dangling frames"),
      P(`The stack has a fixed maximum size. Recursion with no base case, or a very deep one, pushes frame after frame until it is used up, and the program is killed with a segmentation fault. That is a <b>stack overflow</b>. The <code>runaway</code> and <code>crash</code> missions both do it.`),
      P(`Returning the address of a local is a different bug. Because the frame is gone after the return, the pointer refers to memory that will be reused by the next call:`),
      STEP("dangling", () => TRACES.dangling()),
      QUIZ("m3-dangle", "Why is <code>return &amp;date;</code> in a function with a local <code>struct Date date</code> a bug?", ["Structs cannot be returned", "date's frame is popped on return, so the address is no longer valid", "The & operator only works on ints", "It leaks memory"], 1, "date lives in the function's stack frame. When the function returns the frame is popped and that memory can be overwritten. Return the struct by value, or malloc it so it lives on the heap."),
      H("GDB"),
      P(`GDB stands for the GNU Debugger. (GNU stands for "GNU's Not Unix": it is a Unix-like operating system and toolset that is not based on Unix code.) Compile with <code>-g</code> so the program carries debug information such as line numbers and variable names, then start gdb with the program.`),
      TABLE(["command", "what it does"], [
        [`<code>gcc -g stack.c -o program</code>`, `compile with debug info`],
        [`<code>gdb ./program</code>`, `start the debugger on the program`],
        [`<code>list</code>`, `show the source around the current line`],
        [`<code>b 8</code> or <code>break 8</code>`, `set a breakpoint on line 8 (or <code>break factorial</code> for a function)`],
        [`<code>r</code> or <code>run</code>`, `run the program until it stops at a breakpoint or ends`],
        [`<code>info locals</code>`, `show the local variables of the current frame`],
        [`<code>bt</code> or <code>backtrace</code>`, `print the stack of calls, one line per frame`],
        [`<code>next</code>`, `run one line, stepping over function calls`],
        [`<code>step</code>`, `run one line, going into a call`],
        [`<code>continue</code>`, `carry on to the next breakpoint`],
        [`<code>finish</code>`, `run until the current function returns, showing its return value`],
        [`<code>print n</code> or <code>p n</code>`, `print the value of a variable`],
        [`<code>p &amp;ret</code>`, `print the address of a variable (here one named ret)`],
        [`<code>x/4dw &amp;nums</code>`, `examine memory: 4 words, shown as decimal, starting at that address`],
        [`<code>info frame</code>`, `describe the current frame: where it is, its return address and saved registers`],
        [`<code>quit</code>`, `leave gdb`],
      ]),
      NOTE(`<b>Correction:</b> the notes' list is out of order and has some wrong descriptions. <code>gcc -stack.c -o program -g</code> should read <code>gcc -g stack.c -o program</code>. <code>finish</code> does not "escape"; it runs to the end of the current function. <code>next</code> does not "show addresses"; it executes the next line. <code>bt</code> does not "exit out of a function"; it prints the call stack. To leave gdb, use <code>quit</code>.`),
      P(`A typical session on a recursive program:`),
      CODE(C`
$ gcc -g gdbfact.c -o gdbfact
$ gdb ./gdbfact
(gdb) b 5
(gdb) run
(gdb) bt
(gdb) frame 1
(gdb) print n
(gdb) finish
(gdb) quit`, "text"),
      P(`The exact text gdb prints depends on the program, but a backtrace line always names the function, the values of its arguments and the file and line, with <code>#0</code> the active frame at the top and <code>main</code> at the bottom.`),
      QUIZ("m3-bt", "A program is stopped inside the third nested call of <code>factorial</code>, called from <code>main</code>. How many frames does <code>bt</code> show?", ["1", "3", "4", "It cannot say"], 2, "Three factorial frames plus main's own frame: four. main stays on the stack until the program ends."),
      QUIZ("m3-finish", "In gdb, what does <code>finish</code> do?", ["Quit the debugger", "Run until the current function returns", "Delete all breakpoints", "Show the call stack"], 1, "finish keeps running until the current function returns to its caller and then stops, printing the value it returned. <code>bt</code> shows the stack and <code>quit</code> leaves gdb."),
    ],
  });

  // ---------------------------------------------------------------- m4
  add({
    id: "m4", slug: "heap", title: "The heap", ref: "Lecture 4, Tutorial 5",
    brief: [
      P(`The heap is memory you request while the program runs, with <code>malloc</code>, <code>calloc</code> and <code>realloc</code>. It is much larger than the stack and a block stays allocated until you <code>free</code> it, whichever function asked for it. The price: C has no garbage collector, so you manage it yourself.`),
      P(`Four bugs cause most trouble. A <b>leak</b> is a block you never free. A <b>double free</b> frees the same block twice. A <b>use after free</b> touches a block you already gave back. A <b>heap overflow</b> writes past the end of a block, usually because you counted elements instead of bytes. <code>valgrind</code> finds all four.`),
      DIAGRAM("heap-blocks"),
      CODE(C`
int *nums = (int *)malloc(sizeof(int) * 10);   // 40 bytes
if (nums == NULL) {
    return 1;
}
free(nums);
nums = NULL;`),
    ],
    missions: [
      {
        id: "alloc", title: "Allocate the right size",
        text: `<code>alloc.c</code> allocates <code>n</code> ints, but with <code>malloc(n)</code>, which is <code>n</code> bytes, and it never checks the result. Fix both, then check with <code>gcc -g alloc.c -o alloc</code> and <code>valgrind ./alloc</code>.`,
        files: { "alloc.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) {
        return 1;
    }
    int *nums = (int *)malloc(n);
    for (int i = 0; i < n; i++) {
        nums[i] = i * i;
    }
    for (int i = 0; i < n; i++) {
        printf("%d\n", nums[i]);
    }
    free(nums);
    nums = NULL;
    return 0;
}
`) },
        hint: `<code>malloc</code> counts bytes. Use <code>sizeof(int) * n</code>, and test the pointer against <code>NULL</code> before using it.`,
        check: (sh, w) => {
          const src = w.read("alloc.c") || "";
          return prints(w.run("alloc.c", { stdin: "5\n" }), "0\n1\n4\n9\n16\n") && prints(w.run("alloc.c", { stdin: "1\n" }), "0\n") && /sizeof\s*\(\s*int\s*\)/.test(src) && /==\s*NULL|!\s*nums/.test(src) && vgClean(vg(w, "alloc.c", "5\\n"));
        },
        solution: { files: { "alloc.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int n;
    if (scanf("%d", &n) != 1) {
        return 1;
    }
    int *nums = (int *)malloc(sizeof(int) * n);
    if (nums == NULL) {
        return 1;
    }
    for (int i = 0; i < n; i++) {
        nums[i] = i * i;
    }
    for (int i = 0; i < n; i++) {
        printf("%d\n", nums[i]);
    }
    free(nums);
    nums = NULL;
    return 0;
}
`) }, cmds: ["gcc -g alloc.c -o alloc", "echo 5 | valgrind ./alloc"] },
      },
      {
        id: "calloc", title: "Count digits with calloc",
        text: `<code>digits.c</code> counts how often each digit appears on its input, but the counters come from <code>malloc</code>, so they start with whatever the block held. Switch to <code>calloc</code>, which clears the memory to zero.`,
        files: { "digits.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *counts = malloc(10 * sizeof(int));
    if (counts == NULL) {
        return 1;
    }
    int c;
    while ((c = getchar()) != EOF) {
        if (c >= '0' && c <= '9') {
            counts[c - '0']++;
        }
    }
    for (int d = 0; d < 10; d++) {
        if (counts[d] > 0) {
            printf("%d: %d\n", d, counts[d]);
        }
    }
    free(counts);
    return 0;
}
`) },
        hint: `<code>calloc(num, size)</code> takes the number of elements and the size of each, so <code>calloc(10, sizeof(int))</code>.`,
        check: (sh, w) => {
          const src = w.read("digits.c") || "";
          return /\bcalloc\s*\(/.test(src) && !/\bmalloc\s*\(/.test(src) && prints(w.run("digits.c", { stdin: "a1b1c22\n" }), "1: 2\n2: 2\n") && prints(w.run("digits.c", { stdin: "909 and 9\n" }), "0: 1\n9: 3\n");
        },
        solution: { files: { "digits.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *counts = calloc(10, sizeof(int));
    if (counts == NULL) {
        return 1;
    }
    int c;
    while ((c = getchar()) != EOF) {
        if (c >= '0' && c <= '9') {
            counts[c - '0']++;
        }
    }
    for (int d = 0; d < 10; d++) {
        if (counts[d] > 0) {
            printf("%d: %d\n", d, counts[d]);
        }
    }
    free(counts);
    return 0;
}
`) }, cmds: ["gcc -o digits digits.c", "echo a1b1c22 | ./digits"] },
      },
      {
        id: "grow", title: "Grow an array with realloc",
        text: `<code>grow.c</code> reads any number of ints, but its array holds only two, so the third write goes off the end of the block. When the array is full, double its capacity with <code>realloc</code>. It must stay valgrind-clean.`,
        files: { "grow.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int capacity = 2;
    int count = 0;
    int *nums = malloc(capacity * sizeof(int));
    if (nums == NULL) {
        return 1;
    }
    int value;
    while (scanf("%d", &value) == 1) {
        /* TODO: if the array is full, make it bigger with realloc */
        nums[count++] = value;
    }
    long sum = 0;
    for (int i = 0; i < count; i++) {
        sum += nums[i];
    }
    printf("count=%d sum=%ld\n", count, sum);
    free(nums);
    return 0;
}
`) },
        hint: `<code>realloc</code> may move the block and returns the new address. Store it in a temporary first, check it for <code>NULL</code>, then assign it to <code>nums</code>.`,
        check: (sh, w) => /\brealloc\s*\(/.test(w.read("grow.c") || "") && prints(w.run("grow.c", { stdin: "1 2 3 4 5 6 7 8 9 10\n" }), "count=10 sum=55\n") && prints(w.run("grow.c", { stdin: "5\n" }), "count=1 sum=5\n") && vgClean(vg(w, "grow.c", "1 2 3 4 5 6 7 8 9 10\\n")),
        solution: { files: { "grow.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int capacity = 2;
    int count = 0;
    int *nums = malloc(capacity * sizeof(int));
    if (nums == NULL) {
        return 1;
    }
    int value;
    while (scanf("%d", &value) == 1) {
        if (count == capacity) {
            capacity *= 2;
            int *bigger = realloc(nums, capacity * sizeof(int));
            if (bigger == NULL) {
                free(nums);
                return 1;
            }
            nums = bigger;
        }
        nums[count++] = value;
    }
    long sum = 0;
    for (int i = 0; i < count; i++) {
        sum += nums[i];
    }
    printf("count=%d sum=%ld\n", count, sum);
    free(nums);
    return 0;
}
`) }, cmds: ["gcc -g grow.c -o grow", "echo 1 2 3 4 5 6 7 8 9 10 | valgrind ./grow"] },
      },
      {
        id: "leak", title: "Plug the leak",
        text: `<code>leak.c</code> prints three greetings correctly but loses every block it allocates. Build it with <code>-g</code>, run <code>valgrind ./leak</code> to see the leak summary, fix it, and run valgrind again until it says all heap blocks were freed.`,
        files: { "leak.c": nl(C`
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

char *make_greeting(const char *name) {
    char *msg = malloc(strlen(name) + 8);
    if (msg == NULL) {
        return NULL;
    }
    strcpy(msg, "Hello, ");
    strcat(msg, name);
    return msg;
}

int main(void) {
    const char *names[] = { "Ada", "Grace", "Linus" };
    for (int i = 0; i < 3; i++) {
        char *g = make_greeting(names[i]);
        printf("%s\n", g);
    }
    return 0;
}
`) },
        hint: `Whoever receives the block from <code>make_greeting</code> owns it and must free it, once per block.`,
        check: (sh, w) => prints(w.run("leak.c"), "Hello, Ada\nHello, Grace\nHello, Linus\n") && vgClean(vg(w, "leak.c")),
        solution: { files: { "leak.c": nl(C`
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

char *make_greeting(const char *name) {
    char *msg = malloc(strlen(name) + 8);
    if (msg == NULL) {
        return NULL;
    }
    strcpy(msg, "Hello, ");
    strcat(msg, name);
    return msg;
}

int main(void) {
    const char *names[] = { "Ada", "Grace", "Linus" };
    for (int i = 0; i < 3; i++) {
        char *g = make_greeting(names[i]);
        printf("%s\n", g);
        free(g);
    }
    return 0;
}
`) }, cmds: ["gcc -g leak.c -o leak", "valgrind ./leak"] },
      },
      {
        id: "dfree", title: "Fix the double free",
        text: `<code>dfree.c</code> frees the same block twice, once in <code>discard</code> and once in <code>main</code>. The second call corrupts the heap. Make the program free the block exactly once and still print both messages.`,
        files: { "dfree.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

struct item {
    int id;
    int qty;
};

void discard(struct item *it) {
    printf("discarding %d\n", it->id);
    free(it);
}

int main(void) {
    struct item *it = malloc(sizeof(struct item));
    if (it == NULL) {
        return 1;
    }
    it->id = 7;
    it->qty = 3;
    printf("item %d x%d\n", it->id, it->qty);
    discard(it);
    free(it);
    return 0;
}
`) },
        hint: `Decide who owns the block, and let only that function free it.`,
        check: (sh, w) => prints(w.run("dfree.c"), "item 7 x3\ndiscarding 7\n") && count(w.read("dfree.c"), /\bfree\s*\(/g) === 1 && vgClean(vg(w, "dfree.c")),
        solution: { files: { "dfree.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

struct item {
    int id;
    int qty;
};

void discard(struct item *it) {
    printf("discarding %d\n", it->id);
    free(it);
}

int main(void) {
    struct item *it = malloc(sizeof(struct item));
    if (it == NULL) {
        return 1;
    }
    it->id = 7;
    it->qty = 3;
    printf("item %d x%d\n", it->id, it->qty);
    discard(it);
    return 0;
}
`) }, cmds: ["gcc -g dfree.c -o dfree", "valgrind ./dfree"] },
      },
      {
        id: "uaf", title: "Fix the use after free",
        text: `<code>uaf.c</code> prints a value after freeing the block it lives in. It may still print 42 on a good day, which is the danger. Reorder so the block is read first and freed last, and make valgrind report no invalid reads.`,
        files: { "uaf.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *score = malloc(sizeof(int));
    if (score == NULL) {
        return 1;
    }
    *score = 42;
    free(score);
    printf("score: %d\n", *score);
    return 0;
}
`) },
        check: (sh, w) => {
          const src = w.read("uaf.c") || "";
          return prints(w.run("uaf.c"), "score: 42\n") && lastIndex(src, /\bfree\s*\(/) > lastIndex(src, /\bprintf\s*\(/) && vgClean(vg(w, "uaf.c"));
        },
        solution: { files: { "uaf.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *score = malloc(sizeof(int));
    if (score == NULL) {
        return 1;
    }
    *score = 42;
    printf("score: %d\n", *score);
    free(score);
    return 0;
}
`) }, cmds: ["gcc -g uaf.c -o uaf", "valgrind ./uaf"] },
      },
      {
        id: "rect", title: "Create a struct on the heap",
        text: `Finish <code>rect_new</code> in <code>rect.c</code>: allocate a <code>struct rect</code> on the heap, fill it in and return it, or return <code>NULL</code> if <code>malloc</code> fails. The program prints the area for the width and height it reads, and frees the rectangle.`,
        files: { "rect.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

struct rect {
    int w;
    int h;
};

struct rect *rect_new(int w, int h) {
    /* TODO: allocate, check, fill in, return */
    return NULL;
}

int rect_area(const struct rect *r) {
    return r->w * r->h;
}

int main(void) {
    int w, h;
    if (scanf("%d %d", &w, &h) != 2) {
        return 1;
    }
    struct rect *r = rect_new(w, h);
    if (r == NULL) {
        printf("out of memory\n");
        return 1;
    }
    printf("area %d\n", rect_area(r));
    free(r);
    return 0;
}
`) },
        hint: `Use <code>sizeof(struct rect)</code>, not a number, and set <code>r-&gt;w</code> and <code>r-&gt;h</code> through the pointer.`,
        check: (sh, w) => prints(w.run("rect.c", { stdin: "3 4\n" }), "area 12\n") && prints(w.run("rect.c", { stdin: "10 10\n" }), "area 100\n") && vgClean(vg(w, "rect.c", "3 4\\n")),
        solution: { files: { "rect.c": nl(C`
#include <stdio.h>
#include <stdlib.h>

struct rect {
    int w;
    int h;
};

struct rect *rect_new(int w, int h) {
    struct rect *r = malloc(sizeof(struct rect));
    if (r == NULL) {
        return NULL;
    }
    r->w = w;
    r->h = h;
    return r;
}

int rect_area(const struct rect *r) {
    return r->w * r->h;
}

int main(void) {
    int w, h;
    if (scanf("%d %d", &w, &h) != 2) {
        return 1;
    }
    struct rect *r = rect_new(w, h);
    if (r == NULL) {
        printf("out of memory\n");
        return 1;
    }
    printf("area %d\n", rect_area(r));
    free(r);
    return 0;
}
`) }, cmds: ["gcc -g rect.c -o rect", "echo 3 4 | valgrind ./rect"] },
      },
    ],
    notes: [
      H("The heap"),
      P(`Memory is allocated dynamically at run time from an area known as the <b>heap</b>. It is much larger than the stack. Unlike the stack, a heap block is not tied to a function call: it stays valid until you free it, so it can outlive the function that created it, and each block is one contiguous run of bytes that function calls and locals will not disturb.`),
      DIAGRAM("heap-blocks"),
      P(`Which area is each variable in? Here is the notes' example again:`),
      CODE(C`
int a;                    // stored in static/global
int main() {
    int b;                // stored on the stack
    int *p;               // the pointer p is on the stack
    p = malloc(...);      // the block p points at is on the heap
}
int doit(int c) {         // c is on the stack
    static int d;         // static/global
}`),
      NOTE(`When allocation happens but deallocation is missed, you have a <b>memory leak</b>. Some languages (Java, for one) have a garbage collector that finds and frees unreachable memory for you. C has none, so you must manage memory yourself.`),
      H("The allocation functions"),
      P(`All of them need <code>#include &lt;stdlib.h&gt;</code> and return a <code>void *</code>, a pointer with no type attached: it holds an address but says nothing about what is stored there.`),
      NOTE(`<b>Correction:</b> the notes say the <code>void *</code> "must therefore be cast to a specific type". That is true in C++, not in C. In C a <code>void *</code> converts to any object pointer automatically, so <code>int *p = malloc(40);</code> is valid and preferred. The cast in the notes' examples is harmless but unnecessary.`),
      H("malloc"),
      CODE(C`
#include <stdlib.h>
void *malloc(size_t size);`),
      LIST([
        `Requests <code>size</code> bytes of memory.`,
        `Returns a pointer to the allocated block if successful, or <code>NULL</code> if unsuccessful. Always check.`,
        `The block is <b>not</b> cleared: it holds whatever was there before.`,
        `<code>size_t</code> is an unsigned type for sizes. It stands in for specific types such as <code>int</code> or <code>short</code> so the real type can depend on the system.`,
        `Allocating 0 bytes is allowed. You may get <code>NULL</code> or a pointer that must not be dereferenced, and a non-NULL one still has to be freed.`,
      ]),
      CODE(C`
int *nums = (int *)malloc(sizeof(int) * 10);   // 10 ints: with a 4-byte int, 40 bytes`),
      WARN(`<b>Count in bytes.</b> The notes' mistake: <code>nums = (int*)malloc(10)</code> gives only 10 bytes, room for two ints and a half, when you wanted ten. You need <code>sizeof(int) * 10</code>. Use <code>sizeof</code> wherever you can so that arithmetic mistakes cannot creep in.`),
      CODE(C`
int main() {
    int *nums;
    nums = (int *)malloc(sizeof(int) * 10);
    if (nums == NULL) {         // the allocation failed
        return 1;
    }
    free(nums);
    nums = NULL;                // so a second free would be harmless
}

int main() {
    char *chars;
    chars = (char *)malloc(10);
    if (chars == NULL) {
        return 1;
    }
    memset(chars, 0x01, 10);    // give every byte a default value
    free(chars);
    chars = NULL;
}`),
      H("calloc"),
      CODE(C`
#include <stdlib.h>
void *calloc(size_t num, size_t size);`),
      P(`It takes two arguments: <code>num</code>, the number of blocks of contiguous memory, and <code>size</code>, the size of each. The allocated memory is <b>cleared</b> to zero. <code>calloc(10, sizeof(int))</code> gives ten zeroed ints.`),
      H("realloc"),
      CODE(C`
#include <stdlib.h>
void *realloc(void *ptr, size_t size);`),
      P(`It takes memory you already allocated and attempts to resize it. It may need a new block, so it returns a (possibly different) pointer, and the old pointer must not be used after a successful move. The contents are preserved up to the smaller of the old and new sizes. If it fails it returns <code>NULL</code> and the original block is still valid, which is why you keep the result in a temporary first (see the <code>grow</code> mission).`),
      H("free"),
      CODE(C`
#include <stdlib.h>
void free(void *ptr);`),
      P(`Releases memory previously allocated by <code>malloc</code>, <code>calloc</code> or <code>realloc</code>. Passing <code>NULL</code> is allowed and does nothing, which is why setting a freed pointer to <code>NULL</code> is a good habit.`),
      H("Stepping through three programs"),
      STEP("heap", () => TRACES.heap()),
      H("Safety issues"),
      LIST([
        `Deallocate memory that is no longer required. A block you lose track of without freeing it is a leak.`,
        `Never attempt to deallocate memory that was not allocated, and never free a block twice (a <b>double free</b>). A common error is to free memory that has already been freed, or that never came from the allocator.`,
        `Never use memory that has been deallocated (a <b>use after free</b>).`,
        `Know your memory requirements: look at <code>sizeof</code>. A common mistake is forgetting that a C string ends with a null character <code>&#92;0</code>, so storing it needs one byte more than its length.`,
        `Check for success: <code>malloc</code> returns <code>NULL</code> when it fails.`,
      ]),
      P(`<code>valgrind</code> runs your program and reports heap misuse. On the simulator, build with <code>gcc -g</code> and run <code>valgrind ./prog</code>. It prints a heap summary. When every block was freed it says <code>All heap blocks were freed -- no leaks are possible</code>. Otherwise it reports the blocks still in use at exit, which are your leaks, and flags invalid reads, writes and frees.`),
      CODE(C`
$ gcc -g leak.c -o leak
$ valgrind ./leak`, "sh"),
      H("Dynamically creating structures"),
      P(`The heap is how a struct outlives the function that made it. Allocate it with <code>sizeof</code> of the struct, fill it in through the pointer with <code>-&gt;</code> and return the pointer. The caller owns it and eventually frees it. The <code>rect</code> mission does this, and the next lesson builds a linked list out of it.`),
      CODE(C`
struct rect *rect_new(int w, int h) {
    struct rect *r = malloc(sizeof(struct rect));
    if (r == NULL) {
        return NULL;
    }
    r->w = w;
    r->h = h;
    return r;
}`),
      P(`Tutorial 5 starts with the same idea for arrays: <code>int *my_arr = (int *)malloc(sizeof(int) * length);</code> gives an array whose length is only known at run time.`),
      QUIZ("m4-leak", "A function mallocs a block, stores the pointer in a local variable, and returns without calling free. What happens to the block?", ["It is freed automatically when the function returns", "It stays allocated with no way to reach it: a leak", "The program crashes", "It moves to the stack"], 1, "Only the pointer variable (on the stack) is popped. The block is on the heap and stays allocated until the program ends, but nothing points to it any more."),
      QUIZ("m4-malloc10", "<code>int *p = malloc(10);</code> was meant to allocate ten ints. What is wrong?", ["Nothing, malloc counts elements", "It allocates 10 bytes, not 10 ints", "It needs a cast", "p must be a void pointer"], 1, "malloc counts bytes. Ten ints need <code>10 * sizeof(int)</code>, 40 bytes. Writing p[2] already writes past the 10 bytes you own, which is a heap overflow."),
      QUIZ("m4-realloc", "<code>p = realloc(p, 1000);</code> returns NULL. What is true about the original block?", ["It was freed", "It is still valid and still has to be freed", "It was moved to the stack", "It was cleared to zero"], 1, "On failure realloc returns NULL and leaves the old block alone. Assigning the result straight to p loses the only pointer to it, so a failure becomes a leak. Use a temporary."),
    ],
  });

  // ---------------------------------------------------------------- m5
  const LIST_H = nl(C`
#ifndef LIST_H
#define LIST_H

struct node {
    int value;
    struct node *next;
};

struct node *list_init(int value);
void list_add(struct node **head, int value);
void list_delete(struct node **head, struct node *n);
struct node *list_next(const struct node *n);
void list_free(struct node **head);
void list_reverse(struct node **head);

#endif
`);

  const LIST_C = nl(C`
#include <stdio.h>
#include <stdlib.h>
#include "list.h"

struct node *list_init(int value) {
    struct node *head = (struct node *)malloc(sizeof(struct node));
    if (head == NULL) {
        return NULL;
    }
    head->value = value;
    head->next = NULL;
    return head;
}

void list_add(struct node **head, int value) {
    struct node *new_node = (struct node *)malloc(sizeof(struct node));
    if (new_node == NULL) {
        return;
    }
    new_node->value = value;
    new_node->next = NULL;
    if (*head == NULL) {
        *head = new_node;
        return;
    }
    struct node *curr_node = *head;
    while (curr_node->next != NULL) {
        curr_node = curr_node->next;
    }
    curr_node->next = new_node;
}

void list_delete(struct node **head, struct node *n) {
    if (*head == NULL || n == NULL) {
        return;
    }
    if (*head == n) {
        struct node *temp = *head;
        *head = (*head)->next;
        free(temp);
        return;
    }
    struct node *curr_node = *head;
    while (curr_node->next != NULL) {
        if (curr_node->next == n) {
            curr_node->next = n->next;
            free(n);
            return;
        }
        curr_node = curr_node->next;
    }
}

struct node *list_next(const struct node *n) {
    return n->next;
}

void list_free(struct node **head) {
    struct node *curr_node = *head;
    struct node *next_node;
    while (curr_node != NULL) {
        next_node = curr_node->next;
        free(curr_node);
        curr_node = next_node;
    }
    *head = NULL;
}

void list_reverse(struct node **head) {
    struct node *prev = NULL;
    struct node *curr = *head;
    while (curr != NULL) {
        struct node *following = curr->next;
        curr->next = prev;
        prev = curr;
        curr = following;
    }
    *head = prev;
}
`);

  const LIST_C_STUB = nl(C`
#include <stdio.h>
#include <stdlib.h>
#include "list.h"

struct node *list_init(int value) {
    /* TODO: malloc a node, set value, next = NULL, return it */
    return NULL;
}

void list_add(struct node **head, int value) {
    /* TODO: append a new node at the end; *head may be NULL */
}

void list_delete(struct node **head, struct node *n) {
    /* TODO: unlink n and free it; n may be the head or not in the list */
}

struct node *list_next(const struct node *n) {
    /* TODO */
    return NULL;
}

void list_free(struct node **head) {
    /* TODO: free every node, then set *head to NULL */
}

void list_reverse(struct node **head) {
    /* TODO: reverse the links in place */
}
`);

  const MK = C`
static struct node *mk(int v, struct node *next) {
    struct node *n = malloc(sizeof(struct node));
    n->value = v;
    n->next = next;
    return n;
}

static void show(const struct node *head) {
    for (const struct node *n = head; n != NULL; n = n->next) {
        printf("%d ", n->value);
    }
    printf("\n");
}
`;

  const TEST_HDR = nl(C`
#include <stdio.h>
#include "list.h"
#include "list.h"

int main(void) {
    struct node n = { 5, NULL };
    struct node *head = &n;
    if (head->value == 6) {
        head = list_init(1);
        list_add(&head, 2);
        list_delete(&head, head);
        head = list_next(head);
        list_reverse(&head);
        list_free(&head);
    }
    printf("header ok %d\n", n.value);
    return 0;
}
`);

  const TEST_ADD = nl(C`
#include <stdio.h>
#include <stdlib.h>
#include "list.h"
`) + `${MK}` + nl(C`
int main(void) {
    struct node *head = NULL;
    list_add(&head, 1);
    list_add(&head, 2);
    list_add(&head, 3);
    show(head);
    struct node *h2 = list_init(7);
    printf("%d %d\n", h2->value, h2->next == NULL);
    return 0;
}
`);

  const TEST_NEXT = nl(C`
#include <stdio.h>
#include <stdlib.h>
#include "list.h"
`) + `${MK}` + nl(C`
int main(void) {
    struct node *c = mk(3, NULL);
    struct node *b = mk(2, c);
    struct node *a = mk(1, b);
    int sum = 0;
    for (const struct node *n = a; n != NULL; n = list_next(n)) {
        sum += n->value;
    }
    printf("sum %d\n", sum);
    printf("%d %d\n", list_next(c) == NULL, list_next(a) == b);
    return 0;
}
`);

  const TEST_DELETE = nl(C`
#include <stdio.h>
#include <stdlib.h>
#include "list.h"
`) + `${MK}` + nl(C`
int main(void) {
    struct node *c = mk(3, NULL);
    struct node *b = mk(2, c);
    struct node *a = mk(1, b);
    struct node *head = a;
    list_delete(&head, b);
    show(head);
    list_delete(&head, a);
    show(head);
    list_delete(&head, c);
    show(head);
    printf("%d\n", head == NULL);
    list_delete(&head, NULL);
    head = mk(4, NULL);
    struct node stray = { 9, NULL };
    list_delete(&head, &stray);
    show(head);
    free(head);
    printf("done\n");
    return 0;
}
`);

  const TEST_FREE = nl(C`
#include <stdio.h>
#include <stdlib.h>
#include "list.h"
`) + `${MK}` + nl(C`
int main(void) {
    struct node *head = mk(1, mk(2, mk(3, mk(4, NULL))));
    list_free(&head);
    printf("freed %d\n", head == NULL);
    list_free(&head);
    return 0;
}
`);

  const TEST_REV = nl(C`
#include <stdio.h>
#include <stdlib.h>
#include "list.h"
`) + `${MK}` + nl(C`
int main(void) {
    struct node *head = mk(1, mk(2, mk(3, mk(4, NULL))));
    list_reverse(&head);
    show(head);
    list_free(&head);
    head = mk(7, NULL);
    list_reverse(&head);
    show(head);
    list_free(&head);
    list_reverse(&head);
    printf("done %d\n", head == NULL);
    return 0;
}
`);

  const MAIN_C = nl(C`
#include <stdio.h>
#include "list.h"

static void print_list(const struct node *head) {
    for (const struct node *n = head; n != NULL; n = list_next(n)) {
        printf("%d ", n->value);
    }
    printf("\n");
}

int main(void) {
    struct node *head = list_init(10);
    list_add(&head, 20);
    list_add(&head, 30);
    print_list(head);
    list_delete(&head, list_next(head));
    print_list(head);
    list_reverse(&head);
    print_list(head);
    list_free(&head);
    return 0;
}
`);

  const MAKEFILE_START = "CC = gcc\nCFLAGS = -Wall -g\n\napp: main.c list.c\n\t$(CC) $(CFLAGS) -o app main.c\n\nclean:\n\trm -f app\n";
  const MAKEFILE_SOL = "CC = gcc\nCFLAGS = -Wall -g\n\napp: main.o list.o\n\t$(CC) $(CFLAGS) -o app main.o list.o\n\nmain.o: main.c list.h\n\t$(CC) $(CFLAGS) -c main.c\n\nlist.o: list.c list.h\n\t$(CC) $(CFLAGS) -c list.c\n\nclean:\n\trm -f app main.o list.o\n";

  add({
    id: "m5", slug: "linkedlist", title: "Linked lists in C", ref: "Lecture 4, Tutorial 5",
    brief: [
      P(`A linked list is built from three things you already have: structs, dynamic memory and pointers. Each node is a heap block holding a value and a pointer to the next node, and the list is just a pointer to the first one. The last node's <code>next</code> is <code>NULL</code>.`),
      P(`Because <code>list_add</code> and <code>list_delete</code> may need to change which node is first, they take a pointer to the head pointer, <code>struct node **head</code>. You will write the notes' list API (<code>list_init</code>, <code>list_add</code>, <code>list_delete</code>, <code>list_next</code>, <code>list_free</code>) across three files: <code>list.h</code>, <code>list.c</code> and <code>main.c</code>, and build them with a Makefile.`),
      DIAGRAM("linked-list"),
      CODE(C`
struct node {
    int value;
    struct node *next;
};`),
    ],
    missions: [
      {
        id: "header", title: "Write list.h",
        text: `Write <code>list.h</code>: an include guard, <code>struct node</code> (an <code>int value</code> and <code>struct node *next</code>) and prototypes for <code>list_init</code>, <code>list_add</code>, <code>list_delete</code>, <code>list_next</code>, <code>list_free</code> and <code>list_reverse</code>. <code>test_hdr.c</code> includes it twice, so without a guard it will not compile. Never edit the <code>test_*.c</code> files.`,
        files: {
          "list.h": "/* TODO: the header for the linked list */\n",
          "list.c": LIST_C_STUB,
          "test_hdr.c": TEST_HDR,
        },
        hint: `The signatures are in the lesson: <code>struct node *list_init(int value);</code>, <code>void list_add(struct node **head, int value);</code> and so on.`,
        check: (sh, w) => {
          const h = w.read("list.h") || "";
          return /#ifndef/.test(h) && /#define/.test(h) && /#endif/.test(h) && prints(w.run(["list.c", "test_hdr.c"]), "header ok 5\n");
        },
        solution: { files: { "list.h": LIST_H }, cmds: ["gcc -o test_hdr list.c test_hdr.c", "./test_hdr"] },
      },
      {
        id: "addinit", title: "list_init and list_add",
        text: `Implement <code>list_init</code> (malloc one node, return it) and <code>list_add</code> (append at the end; <code>*head</code> may be <code>NULL</code>) in <code>list.c</code>. Check with <code>gcc -o test_add list.c test_add.c &amp;&amp; ./test_add</code>.`,
        files: { "list.c": LIST_C_STUB, "test_add.c": TEST_ADD },
        hint: `Walk with a <code>curr_node</code> until <code>curr_node-&gt;next</code> is <code>NULL</code>, then attach the new node. Handle the empty list first.`,
        check: (sh, w) => prints(w.run(["list.c", "test_add.c"]), "1 2 3 \n7 1\n"),
        solution: { files: { "list.h": LIST_H, "list.c": LIST_C }, cmds: ["gcc -o test_add list.c test_add.c", "./test_add"] },
      },
      {
        id: "next", title: "list_next and traversing",
        text: `Implement <code>list_next</code>, which returns the next node. <code>test_next.c</code> walks a list using it, so it checks the walk, the end of the list and the next pointer of the first node.`,
        files: { "test_next.c": TEST_NEXT },
        check: (sh, w) => prints(w.run(["list.c", "test_next.c"]), "sum 6\n1 1\n"),
        solution: { files: { "list.h": LIST_H, "list.c": LIST_C }, cmds: ["gcc -o test_next list.c test_next.c", "./test_next"] },
      },
      {
        id: "delete", title: "list_delete",
        text: `Implement <code>list_delete</code>. It must handle a middle node, the head, the last remaining node, a <code>NULL</code> node and a node that is not in the list at all, and it must <code>free</code> what it removes. Test with <code>test_delete.c</code>.`,
        files: { "test_delete.c": TEST_DELETE },
        hint: `If <code>*head == n</code>, move the head forward first. Otherwise find the node whose <code>next</code> is <code>n</code>, and link past it before freeing.`,
        check: (sh, w) => prints(w.run(["list.c", "test_delete.c"]), "1 3 \n3 \n\n1\n4 \ndone\n"),
        solution: { files: { "list.h": LIST_H, "list.c": LIST_C }, cmds: ["gcc -o test_delete list.c test_delete.c", "./test_delete"] },
      },
      {
        id: "free", title: "list_free and valgrind",
        text: `Implement <code>list_free</code>: free every node, then set <code>*head</code> to <code>NULL</code>. Save the <code>next</code> pointer before you free each node. Check <code>valgrind</code> reports all heap blocks freed for <code>test_free.c</code>.`,
        files: { "test_free.c": TEST_FREE },
        hint: `Once a node is freed you may not read <code>node-&gt;next</code>.`,
        check: (sh, w) => prints(w.run(["list.c", "test_free.c"]), "freed 1\n") && vgClean(vg(w, "list.c test_free.c")),
        solution: { files: { "list.h": LIST_H, "list.c": LIST_C }, cmds: ["gcc -g -o test_free list.c test_free.c", "valgrind ./test_free"] },
      },
      {
        id: "reverse", title: "Reverse a list in place",
        text: `Implement <code>list_reverse</code>, which reverses the links without allocating any new nodes. It must also cope with a single node and an empty list. Test with <code>test_rev.c</code>.`,
        files: { "test_rev.c": TEST_REV },
        hint: `Keep three pointers, <code>prev</code>, <code>curr</code> and the node after <code>curr</code>, and flip one link per step.`,
        check: (sh, w) => prints(w.run(["list.c", "test_rev.c"]), "4 3 2 1 \n7 \ndone 1\n") && vgClean(vg(w, "list.c test_rev.c")),
        solution: { files: { "list.h": LIST_H, "list.c": LIST_C }, cmds: ["gcc -g -o test_rev list.c test_rev.c", "valgrind ./test_rev"] },
      },
      {
        id: "make", title: "Build three files with make",
        text: `<code>main.c</code> uses your list. The starter <code>Makefile</code> compiles only <code>main.c</code>, so it cannot link. Rewrite it so <code>app</code> is linked from <code>main.o</code> and <code>list.o</code>, each object depends on its <code>.c</code> file and on <code>list.h</code>, and <code>make</code> then <code>./app</code> prints the three lines.`,
        files: { "main.c": MAIN_C, "Makefile": MAKEFILE_START },
        hint: `Separate rules: <code>main.o: main.c list.h</code> compiles with <code>-c</code>, and the final rule links the two objects.`,
        check: (sh, w) => {
          const mf = w.read("Makefile") || "";
          if (!(/main\.o/.test(mf) && /list\.o/.test(mf) && /list\.h/.test(mf))) return false;
          const r = w.sh("rm -f app main.o list.o; make && ./app");
          return r.status === 0 && r.out.endsWith("10 20 30 \n10 30 \n30 10 \n");
        },
        solution: { files: { "list.h": LIST_H, "list.c": LIST_C, "Makefile": MAKEFILE_SOL }, cmds: ["make", "./app"] },
      },
    ],
    notes: [
      H("Linked lists in C"),
      P(`We can build a linked list in C using structs, dynamic memory allocation and pointers. A node holds data and a pointer to the next node:`),
      CODE(C`
struct node {
    void *data;
    struct node *next;
};`),
      P(`Using <code>void *data</code> makes a list that can carry any type, at the cost of casts and of remembering what each pointer really points at. The tutorial uses a simpler node holding an <code>int</code>, which is what the missions use:`),
      CODE(C`
struct node {
    int value;
    struct node *next;
};`),
      STEP("linkedList", () => TRACES.linkedList()),
      H("The files"),
      P(`The tutorial splits the list into a header with the declarations, a source file with the definitions, and a <code>main.c</code> that uses them. (Header guards, <code>extern</code> and the compiler pipeline are covered in their own lessons.)`),
      CODE(C`
/* list.h */
#ifndef LIST_H
#define LIST_H

struct node {
    int value;
    struct node *next;
};

struct node *list_init(int value);
void list_add(struct node **head, int value);
void list_delete(struct node **head, struct node *n);
struct node *list_next(const struct node *n);
void list_free(struct node **head);

#endif`),
      LIST([
        `Include the <b>header</b>, not the <code>.c</code> file: <code>#include "list.h"</code>. If you <code>#include "file_1.c"</code> in <code>file_2.c</code> and compile both together, the function is defined twice and the build fails. Put signatures in a <code>.h</code> and definitions in a <code>.c</code>.`,
        `Watch for cycles: if <code>file_1</code> includes <code>file_2</code> and <code>file_2</code> includes <code>file_1</code>, the preprocessor loops. Header guards (<code>#ifndef LIST_H</code>, <code>#define LIST_H</code>, <code>#endif</code>) stop a header being included twice.`,
        `A name can be <b>declared</b> many times but <b>defined</b> only once. <code>int x = 5; int x = 10;</code> is an error (redefinition); a prototype or an <code>extern</code> declaration can appear in every file that needs the name.`,
      ]),
      NOTE(`<b>Correction:</b> the notes say "anything can be defined multiple times, but only declared once". It is the other way round: a declaration (a function prototype, <code>extern int a;</code>) may be repeated, but a definition (the function body, <code>int a = 5;</code>) may appear only once in the whole program.`),
      H("list_init"),
      CODE(C`
/* Creates a new list by creating a head node.
   int value: the value to store in the head node.
   Returns a pointer to the newly created node. */
struct node *list_init(int value) {
    struct node *head = (struct node *)malloc(sizeof(struct node));
    head->value = value;
    head->next = NULL;
    return head;
}`),
      P(`Always check the <code>malloc</code> result in real code: if <code>head</code> is <code>NULL</code>, return <code>NULL</code> before dereferencing it. The missions do.`),
      H("list_add"),
      CODE(C`
/* Adds a node holding value to the end of an existing list. */
void list_add(struct node **head, int value) {
    struct node *new_node = (struct node *)malloc(sizeof(struct node));
    new_node->value = value;
    new_node->next = NULL;
    if (*head == NULL) {          // empty list: the new node is the head
        *head = new_node;
        return;
    }
    struct node *curr_node = *head;
    while (curr_node->next != NULL) {
        curr_node = curr_node->next;
    }
    curr_node->next = new_node;
}`),
      P(`The first parameter is a <code>struct node **</code> because the function may have to change the caller's head pointer (when the list is empty). Passing <code>head</code> by value would change only a copy. Call it as <code>list_add(&amp;head, 5)</code>.`),
      H("list_delete"),
      CODE(C`
/* Removes the specified node from the list and frees it. */
void list_delete(struct node **head, struct node *n) {
    if (*head == NULL || n == NULL) {
        return;
    }
    if (*head == n) {                   // deleting the head node
        struct node *temp = *head;
        *head = (*head)->next;
        free(temp);
        return;
    }
    struct node *curr_node = *head;
    while (curr_node->next != NULL) {
        if (curr_node->next == n) {     // found the node to delete
            curr_node->next = n->next;
            free(n);
            return;
        }
        curr_node = curr_node->next;
    }
}`),
      P(`There are two cases: the node is the head (move the head pointer along first) or it is somewhere else (find its predecessor and link past it). Unlink first, free last.`),
      H("list_next and list_free"),
      CODE(C`
struct node *list_next(const struct node *n) {
    return n->next;
}

/* Frees all existing nodes in a list. */
void list_free(struct node **head) {
    if (*head == NULL) {
        return;
    }
    struct node *curr_node = *head;
    struct node *next_node;
    while (curr_node != NULL) {
        next_node = curr_node->next;    // remember the next node BEFORE freeing
        free(curr_node);
        curr_node = next_node;
    }
    *head = NULL;                       // leave no dangling head
}`),
      P(`<code>const struct node *n</code> promises that <code>list_next</code> will not change the node it is given. Freeing a node and then reading its <code>next</code> field is a use after free, so <code>list_free</code> copies it out first.`),
      QUIZ("m5-pp", "Why does <code>list_add</code> take a <code>struct node **head</code> rather than a <code>struct node *head</code>?", ["Pointers to pointers are faster", "It may have to change the caller's head pointer, for example when the list is empty", "Because struct node is too big to pass", "It is required by malloc"], 1, "C passes arguments by value. A function given only the head pointer could change what it points at but not the caller's variable. With the address of the head pointer, it can assign to it."),
      QUIZ("m5-free", "In <code>list_free</code>, what goes wrong if you write <code>free(curr_node); curr_node = curr_node-&gt;next;</code>?", ["Nothing, it works", "A memory leak", "A use after free: the next pointer is read from freed memory", "A double free"], 2, "The second statement reads a field of a block that has just been given back. Copy the next pointer into a local first, as the notes do."),
      QUIZ("m5-delete", "In <code>list_delete</code>, why does the code check <code>*head == n</code> separately?", ["The head has no predecessor to relink, so the head pointer itself must move", "The head cannot be freed", "To avoid a double free", "It is only a speed optimisation"], 0, "Every other node is unlinked by changing its predecessor's next pointer. The head has no predecessor, so the caller's head pointer must be updated instead."),
    ],
  });

  // ---------------------------------------------------------------- m6
  const fileOf = (r, p) => { const n = r.sh && r.sh.get(p); return n && n.t === "f" ? n.content : null; };

  add({
    id: "m6", slug: "cfiles", title: "Files in C", ref: "Tutorial 3, Lecture 3",
    brief: [
      P(`A C program reaches a file through a <code>FILE *</code>. You open it with <code>fopen(path, mode)</code>, read or write with <code>fgets</code>, <code>fscanf</code>, <code>fprintf</code> and <code>fputs</code>, and close it with <code>fclose</code>. The <b>mode</b> decides what is allowed: <code>"r"</code> reads, <code>"w"</code> creates or empties, <code>"a"</code> appends.`),
      P(`<code>fopen</code> returns <code>NULL</code> when it cannot open the file, for example when it does not exist. Always test for it, and use <code>perror</code> to say why. Underneath, reading and writing a file is done through system calls to the operating system.`),
      CODE(C`
FILE *file = fopen("missingno", "r");
if (file == NULL) {
    perror("unable to open file");
    return 1;
}
fclose(file);`),
    ],
    missions: [
      {
        id: "missing", title: "Handle a missing file",
        text: `<code>open.c</code> opens the file named on the command line but never checks the result. When the file does not exist it must print <code>unable to open file: ...</code> with <code>perror</code> on stderr and exit with status 1. For an existing file it prints <code>opened</code>. Try <code>./open missingno</code> and <code>./open hello.txt</code>.`,
        files: {
          "hello.txt": "hello\n",
          "open.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        fprintf(stderr, "usage: open FILE\n");
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    /* TODO: if file is NULL, perror("unable to open file") and return 1 */
    printf("opened\n");
    fclose(file);
    return 0;
}
`),
        },
        hint: `<code>if (file == NULL) { perror("unable to open file"); return 1; }</code>`,
        check: (sh, w) => {
          const good = w.run("open.c", { args: ["./open", w.path("hello.txt")] });
          const bad = w.run("open.c", { args: ["./open", w.path("missingno")] });
          return prints(good, "opened\n") && !bad.signal && bad.status === 1 && /unable to open file/.test(bad.err || "");
        },
        solution: { files: { "open.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        fprintf(stderr, "usage: open FILE\n");
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    if (file == NULL) {
        perror("unable to open file");
        return 1;
    }
    printf("opened\n");
    fclose(file);
    return 0;
}
`) }, cmds: ["gcc -o open open.c", "./open hello.txt", "./open missingno"] },
      },
      {
        id: "numbered", title: "Number the lines",
        text: `Finish <code>numbered.c</code> so it reads the file line by line with <code>fgets</code> and prints each line as <code>1: text</code>, <code>2: text</code> and so on. Try it on <code>lines.txt</code>.`,
        files: {
          "lines.txt": "alpha\nbeta\ngamma\n",
          "numbered.c": nl(C`
#include <stdio.h>
#define MAXLINELENGTH 100

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    if (file == NULL) {
        perror("unable to open file");
        return 1;
    }
    char buffer[MAXLINELENGTH];
    /* TODO: print each line with its number */
    fclose(file);
    return 0;
}
`),
        },
        hint: `<code>while (fgets(buffer, MAXLINELENGTH, file))</code> loops until the end of the file. <code>fgets</code> keeps the newline, so you do not need to add one.`,
        check: (sh, w) => {
          const a = w.run("numbered.c", { args: ["./numbered", w.path("lines.txt")] });
          const r = w.sh("printf 'x\\ny' > two.txt && gcc -o numbered_t numbered.c && ./numbered_t two.txt");
          return prints(a, "1: alpha\n2: beta\n3: gamma\n") && r.status === 0 && r.out === "1: x\n2: y";
        },
        solution: { files: { "numbered.c": nl(C`
#include <stdio.h>
#define MAXLINELENGTH 100

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    if (file == NULL) {
        perror("unable to open file");
        return 1;
    }
    char buffer[MAXLINELENGTH];
    int n = 1;
    while (fgets(buffer, MAXLINELENGTH, file)) {
        printf("%d: %s", n, buffer);
        n++;
    }
    fclose(file);
    return 0;
}
`) }, cmds: ["gcc -o numbered numbered.c", "./numbered lines.txt"] },
      },
      {
        id: "wc", title: "Write your own wc",
        text: `Make <code>count.c</code> print the number of lines, words and bytes in the file named on the command line, as <code>lines words bytes</code> separated by spaces, like <code>wc</code>. A line is counted by its newline, a word is a run of non-space characters.`,
        files: { "count.c": nl(C`
#include <stdio.h>
#include <ctype.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    if (file == NULL) {
        perror("unable to open file");
        return 1;
    }
    long lines = 0, words = 0, bytes = 0;
    /* TODO: read with fgetc until EOF, updating the three counts */
    printf("%ld %ld %ld\n", lines, words, bytes);
    fclose(file);
    return 0;
}
`) },
        hint: `A word starts when a non-space character follows a space (or the start of the file). Track an <code>in_word</code> flag.`,
        check: (sh, w) => {
          const t = (data, want) => { const r = w.sh(`printf '${data}' > in.txt && gcc -o count_t count.c && ./count_t in.txt`); return r.status === 0 && r.out === want; };
          return t("one two\\nthree\\n", "2 3 14\n") && t("  spaced   out\\n\\nend", "2 3 19\n") && t("", "0 0 0\n");
        },
        solution: { files: { "count.c": nl(C`
#include <stdio.h>
#include <ctype.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    if (file == NULL) {
        perror("unable to open file");
        return 1;
    }
    long lines = 0, words = 0, bytes = 0;
    int in_word = 0;
    int c;
    while ((c = fgetc(file)) != EOF) {
        bytes++;
        if (c == '\n') {
            lines++;
        }
        if (isspace(c)) {
            in_word = 0;
        } else if (!in_word) {
            in_word = 1;
            words++;
        }
    }
    printf("%ld %ld %ld\n", lines, words, bytes);
    fclose(file);
    return 0;
}
`) }, cmds: ["gcc -o count count.c", "printf 'one two\\nthree\\n' > in.txt", "./count in.txt"] },
      },
      {
        id: "csv", title: "Write a CSV report",
        text: `<code>report.c</code> takes an input file and an output file. Read <code>name score</code> pairs from the input with <code>fscanf</code> and write a CSV to the output with <code>fprintf</code>: a header line <code>name,score</code>, one line per pair, then a final line <code>total,N</code> with the sum of the scores.`,
        files: { "report.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 3) {
        return 2;
    }
    FILE *in = fopen(argv[1], "r");
    FILE *out = fopen(argv[2], "w");
    if (in == NULL || out == NULL) {
        perror("fopen");
        return 1;
    }
    char name[50];
    int score;
    /* TODO: header, one row per pair, then the total */
    fclose(in);
    fclose(out);
    return 0;
}
`) },
        hint: `<code>while (fscanf(in, "%49s %d", name, &amp;score) == 2)</code> stops at the end of the input.`,
        check: (sh, w) => {
          const t = (data, want) => { const r = w.sh(`printf '${data}' > in.txt && gcc -o report_t report.c && ./report_t in.txt out.csv`); return r.status === 0 && fileOf(r, w.path("out.csv")) === want; };
          return t("alice 90\\nbob 85\\ncarol 77\\n", "name,score\nalice,90\nbob,85\ncarol,77\ntotal,252\n") && t("zed 5\\n", "name,score\nzed,5\ntotal,5\n") && t("", "name,score\ntotal,0\n");
        },
        solution: { files: { "report.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 3) {
        return 2;
    }
    FILE *in = fopen(argv[1], "r");
    FILE *out = fopen(argv[2], "w");
    if (in == NULL || out == NULL) {
        perror("fopen");
        return 1;
    }
    char name[50];
    int score;
    int total = 0;
    fprintf(out, "name,score\n");
    while (fscanf(in, "%49s %d", name, &score) == 2) {
        fprintf(out, "%s,%d\n", name, score);
        total += score;
    }
    fprintf(out, "total,%d\n", total);
    fclose(in);
    fclose(out);
    return 0;
}
`) }, cmds: ["printf 'alice 90\\nbob 85\\n' > in.txt", "gcc -o report report.c", "./report in.txt out.csv", "cat out.csv"] },
      },
      {
        id: "append", title: "Append, do not overwrite",
        text: `<code>log.c</code> adds its first argument to <code>log.txt</code>, but every run replaces the whole file. Fix the mode so that <code>./log one</code>, <code>./log two</code>, <code>./log three</code> leave all three lines in the file.`,
        files: { "log.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen("log.txt", "w");
    if (file == NULL) {
        perror("log.txt");
        return 1;
    }
    fprintf(file, "%s\n", argv[1]);
    fclose(file);
    return 0;
}
`) },
        hint: `Look at the mode table in the notes. One of the modes starts every write at the end of the file and never empties it.`,
        check: (sh, w) => {
          const r = w.sh("rm -f log.txt; gcc -o log_t log.c && ./log_t first && ./log_t second && ./log_t third");
          return r.status === 0 && fileOf(r, w.path("log.txt")) === "first\nsecond\nthird\n";
        },
        solution: { files: { "log.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen("log.txt", "a");
    if (file == NULL) {
        perror("log.txt");
        return 1;
    }
    fprintf(file, "%s\n", argv[1]);
    fclose(file);
    return 0;
}
`) }, cmds: ["gcc -o log log.c", "./log one", "./log two", "cat log.txt"] },
      },
      {
        id: "size", title: "Find a file's size with fseek",
        text: `Make <code>filesize.c</code> print the size in bytes of the file named on the command line, using <code>fseek(file, 0, SEEK_END)</code> and <code>ftell</code>. It should print just the number and a newline.`,
        files: { "filesize.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    if (file == NULL) {
        perror("unable to open file");
        return 1;
    }
    long size = 0;
    /* TODO: seek to the end, then ask where you are */
    printf("%ld\n", size);
    fclose(file);
    return 0;
}
`) },
        check: (sh, w) => {
          const t = (data, want) => { const r = w.sh(`printf '${data}' > in.txt && gcc -o filesize_t filesize.c && ./filesize_t in.txt`); return r.status === 0 && r.out === want; };
          return t("hello, world\\n", "13\n") && t("abc", "3\n") && t("", "0\n") && /fseek\s*\(/.test(w.read("filesize.c") || "") && /ftell\s*\(/.test(w.read("filesize.c") || "");
        },
        solution: { files: { "filesize.c": nl(C`
#include <stdio.h>

int main(int argc, char **argv) {
    if (argc < 2) {
        return 2;
    }
    FILE *file = fopen(argv[1], "r");
    if (file == NULL) {
        perror("unable to open file");
        return 1;
    }
    fseek(file, 0, SEEK_END);
    long size = ftell(file);
    printf("%ld\n", size);
    fclose(file);
    return 0;
}
`) }, cmds: ["gcc -o filesize filesize.c", "./filesize hello.txt"] },
      },
    ],
    notes: [
      H("Files in C"),
      P(`The operating system presents files as an abstraction over persistent storage, which is really fixed-size blocks with numeric addresses. A file can have any length, has a name and metadata (owner, last modifier and so on) and is arranged in a hierarchy of folders. Reading or writing a file is done through system calls (the OS's API).`),
      P(`In C, <code>FILE</code> is a struct defined in <code>stdio.h</code> that describes an open file. You work with a pointer to it, and the program starts with three already open: <code>stdin</code>, <code>stdout</code> and <code>stderr</code>.`),
      LIST([
        `Open the file: <code>FILE *fopen(const char *path, const char *mode);</code>, for example <code>FILE *myfile = fopen("turtles.txt", "w");</code>`,
        `Read text with <code>int fscanf(FILE *stream, const char *format, ...);</code>, or <code>fgets</code> for a line.`,
        `Write text with <code>int fprintf(FILE *stream, const char *format, ...);</code> or <code>fputs</code>.`,
        `Close the file with <code>int fclose(FILE *fp);</code>.`,
      ]),
      H("File modes"),
      TABLE(["mode", "reading", "writing", "if the file does not exist", "if it exists"], [
        [`<code>"r"</code>`, `yes`, `no`, `fopen fails (NULL)`, `opened, positioned at the start`],
        [`<code>"r+"</code>`, `yes`, `yes`, `fopen fails (NULL)`, `opened at the start, not emptied`],
        [`<code>"w"</code>`, `no`, `yes`, `created`, `emptied (truncated to 0 bytes)`],
        [`<code>"w+"</code>`, `yes`, `yes`, `created`, `emptied`],
        [`<code>"a"</code>`, `no`, `yes, always at the end`, `created`, `kept, writes go to the end`],
        [`<code>"a+"</code>`, `yes`, `yes, always at the end`, `created`, `kept, reading starts at the start`],
      ]),
      P(`Adding <code>x</code> (<code>"wx"</code> or <code>"w+x"</code>) makes <code>fopen</code> fail if the file already exists, so you never overwrite one by accident.`),
      H("Checking that fopen worked"),
      CODE(C`
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv) {
    // attempt to open a file that does not exist
    FILE *file = fopen("missingno", "r");
    if (file == NULL) {
        perror("unable to open file");     // unable to open file: No such file or directory
        return 1;
    }
    fclose(file);
    return 0;
}`),
      P(`<code>perror</code> prints your text, then a colon, then the reason for the last error (taken from <code>errno</code>), on stderr.`),
      H("Finding the size of a file"),
      CODE(C`
fseek(file, 0, SEEK_END);        // seek to the end of the file
long size = ftell(file);         // the current position is the size in bytes`),
      NOTE(`<code>ftell</code> returns a <code>long</code>. The notes store it in an <code>int</code>, which works for small files but can overflow for very large ones. <code>fseek(file, 10, SEEK_SET)</code> moves the position to byte 10 counted from the start, <code>SEEK_CUR</code> counts from the current position and <code>SEEK_END</code> from the end.`),
      H("The notes' file-modes program"),
      CODE(C`
/* Return codes: -1 error opening the file, 0 reached the end of main */
#include <stdio.h>
#define MAXLINELENGTH 100

int main(void) {
    FILE *file;
    file = fopen("file.txt", "a");            // opens the file
    if (file == NULL) {
        perror("Error Opening File");
        return -1;
    }
    char buffer[MAXLINELENGTH];
    while (fgets(buffer, MAXLINELENGTH, file)) {   // print all data from the file
        printf("%s", buffer);
    }
    printf("\n\n");
    fseek(file, 10, SEEK_SET);                // place the position after 10 bytes
    fgets(buffer, MAXLINELENGTH, file);
    printf("%s", buffer);
    printf("\n");
    printf("%ld", ftell(file));               // where is the position now?
    fprintf(file, "Hello, World!\n");         // write a string with fprintf
    fputs("This is a test file.\n", file);    // write another with fputs
    int number = 42;
    fprintf(file, "The answer is %d.\n", number);
    fclose(file);                             // close the file
    return 0;
}`),
      NOTE(`<b>Correction:</b> the program opens the file with mode <code>"a"</code> and then tries to read it. Append mode is write-only, so the <code>fgets</code> calls fail and nothing is printed. To read the existing content and then add to it you need <code>"a+"</code> (or <code>"r+"</code>). Also, in append mode every write goes to the end of the file whatever <code>fseek</code> says. And returning <code>-1</code> from <code>main</code> gives the shell exit status 255, because statuses are one byte.`),
      P(`<code>fgets(buffer, size, file)</code> reads up to <code>size - 1</code> characters, stops after a newline (which it keeps) and always null-terminates. It returns <code>NULL</code> at the end of the file, which is why it works as a loop condition.`),
      H("Array of structs from input"),
      P(`The notes' cricketer program reads eleven names and scores into an array of structs with <code>scanf</code> and prints them as <code>1. D. Bradman: 99</code>. The <code>team</code> mission in the structs lesson is a three-batter version of it. The same loop works on a file if you swap <code>scanf</code> for <code>fscanf(file, ...)</code>.`),
      QUIZ("m6-modes", "You run a program that does <code>fopen(\"data.txt\", \"w\")</code> on a 10 KB file and immediately <code>fclose</code>s it. How big is the file now?", ["10 KB, unchanged", "0 bytes", "The program fails because the file exists", "It depends on whether you wrote anything"], 1, "Mode w creates the file if it is missing and empties it if it exists, the moment it is opened. Use a for append, r for reading, or wx to refuse to overwrite."),
      QUIZ("m6-null", "Which call is wrong when <code>fopen</code> failed?", ["perror(\"unable to open file\")", "return 1", "fclose(file)", "if (file == NULL)"], 2, "fopen returned NULL, so there is no open file to close. Calling fclose(NULL) is undefined behaviour. Check for NULL first, report and return."),
    ],
  });

})(typeof window !== "undefined" ? window : globalThis);
