(function (g) {
  "use strict";
  const { P, H, CODE, NOTE, WARN, LIST, TABLE, QUIZ, STEP, DIAGRAM, add } = g.COURSE;
  const raw = String.raw;

  const R = (w, f, o) => {
    try { return w.run(f, o || {}); } catch (e) { return { out: "", status: -1 }; }
  };
  const cases = (w, f, list) => list.every(c => {
    const r = R(w, f, c[0]);
    return r.status === 0 && r.out === c[1];
  });
  const has = (w, f, re) => { const s = w.read(f); return s !== null && re.test(s); };
  const builds = (w, f, flags) => { try { return !!w.compile(f, { flags: flags || [] }).ok; } catch (e) { return false; } };

  // ------------------------------------------------------------------ c1
  add({
    id: "c1", slug: "firstc", title: "Your first C program", ref: "Tutorial 2, Week 1 readings",
    brief: [
      P("C turns your text into a running program in four steps: the <b>preprocessor</b> pastes in headers and expands macros, the <b>compiler</b> produces assembly, the <b>assembler</b> makes an object file, and the <b>linker</b> joins object files into one executable. <code>gcc</code> does all four for you."),
      P("A program starts at <code>main</code>. Its return value is the exit status the shell sees: 0 means success. When you run <code>./prog a b</code>, the arguments arrive as strings in <code>argv</code> and the count in <code>argc</code>. <code>argv[0]</code> is the program's own name, so there is always at least one."),
      CODE(raw`
#include <stdio.h>

int main(int argc, char *argv[]) {
    for (int i = 1; i < argc; i++) {
        printf("%s ", argv[i]);
    }
    return 0;
}
`),
      P("Always compile with <code>-Wall</code> so the compiler warns you about suspicious code. The missions below are in <code>~/work/firstc/</code>."),
    ],
    missions: [
      {
        id: "hello", title: "Write hello.c",
        text: "Make <code>hello.c</code> print <code>Hello, World!</code> and a newline. Compile it with <code>gcc -Wall -o hello hello.c</code> and run <code>./hello</code>.",
        files: { "hello.c": raw`#include <stdio.h>

int main(void) {
    return 0;
}
` },
        hint: "Use <code>printf</code> and put the <code>\\n</code> inside the string.",
        check: (sh, w) => w.exists("hello") && cases(w, "hello.c", [[{}, "Hello, World!\n"]]) &&
          w.ranHere(/^gcc\b.*-Wall/, h => h.status === 0) && w.ranHere(/^\.\/hello\b/, h => h.out.includes("Hello, World!")),
        solution: {
          files: { "hello.c": raw`#include <stdio.h>

int main(void) {
    printf("Hello, World!\n");
    return 0;
}
` }, cmds: ["gcc -Wall -o hello hello.c", "./hello"]
        },
      },
      {
        id: "args", title: "Print the arguments",
        text: "Make <code>args.c</code> print <code>argc=N</code> on the first line, then each argument (not the program name) on its own line. Compile it, then run it with some arguments, for example <code>./args one two</code>.",
        files: { "args.c": raw`#include <stdio.h>

int main(int argc, char *argv[]) {
    return 0;
}
` },
        hint: "The loop starts at 1 because <code>argv[0]</code> is the program's own name.",
        check: (sh, w) => cases(w, "args.c", [
          [{ args: ["a", "bb"] }, "argc=3\na\nbb\n"],
          [{ args: [] }, "argc=1\n"],
          [{ args: ["x y"] }, "argc=2\nx y\n"],
        ]) && w.ranHere(/^\.\/args\s+\S/, h => /^argc=\d+/.test(h.out)),
        solution: {
          files: { "args.c": raw`#include <stdio.h>

int main(int argc, char *argv[]) {
    printf("argc=%d\n", argc);
    for (int i = 1; i < argc; i++) {
        printf("%s\n", argv[i]);
    }
    return 0;
}
` }, cmds: ["gcc -Wall -o args args.c", "./args one two"]
        },
      },
      {
        id: "fix", title: "Fix the compile errors",
        text: "<code>broken.c</code> does not compile. Read what <code>gcc -Wall -o broken broken.c</code> complains about, fix every problem, and run it. It should print <code>total=15</code>.",
        files: { "broken.c": raw`int main(void) {
    int a = 5
    int b = 10;
    total = a + b;
    printf("total=%d\n", total);
    return 0;
}
` },
        hint: "There are three problems: a missing semicolon, a variable that was never declared, and a missing <code>#include</code>.",
        check: (sh, w) => builds(w, "broken.c", ["-Wall"]) && has(w, "broken.c", /#include\s*<stdio\.h>/) &&
          cases(w, "broken.c", [[{}, "total=15\n"]]) && w.ranHere(/^\.\/broken\b/, h => h.out.includes("total=15")),
        solution: {
          files: { "broken.c": raw`#include <stdio.h>

int main(void) {
    int a = 5;
    int b = 10;
    int total = a + b;
    printf("total=%d\n", total);
    return 0;
}
` }, cmds: ["gcc -Wall -o broken broken.c", "./broken"]
        },
      },
      {
        id: "status", title: "Return an exit status",
        text: "Make <code>status.c</code> return the number of arguments it was given (not counting the program name) as its exit status. Run <code>./status a b c; echo $?</code> and see the 3.",
        files: { "status.c": raw`int main(int argc, char *argv[]) {
    return 0;
}
` },
        hint: "<code>argc</code> counts the program name too.",
        check: (sh, w) => [[[], 0], [["a"], 1], [["a", "b", "c"], 3]].every(c => R(w, "status.c", { args: c[0] }).status === c[1]) &&
          w.ranHere(/echo\s+\$\?/, h => h.out.trim().endsWith("3")),
        solution: {
          files: { "status.c": raw`int main(int argc, char *argv[]) {
    return argc - 1;
}
` }, cmds: ["gcc -Wall -o status status.c", "./status a b c; echo $?"]
        },
      },
      {
        id: "stages", title: "Compile in two steps",
        text: "Compile <code>hello.c</code> to an object file with <code>gcc -c</code>, then link it into a program called <code>hello2</code>, then run it. Look at the files with <code>ls</code>.",
        files: { "hello.c": raw`#include <stdio.h>

int main(void) {
    printf("Hello, World!\n");
    return 0;
}
` },
        hint: "<code>gcc -c hello.c</code> makes <code>hello.o</code>. Then <code>gcc hello.o -o hello2</code>.",
        check: (sh, w) => w.exists("hello.o") && w.exists("hello2") && w.ranHere(/^gcc\s+(-\S+\s+)*-c\b/) &&
          w.ranHere(/^\.\/hello2/, h => h.out.includes("Hello, World!")),
        solution: { files: { "hello.c": raw`#include <stdio.h>

int main(void) {
    printf("Hello, World!\n");
    return 0;
}
` }, cmds: ["gcc -c hello.c", "gcc hello.o -o hello2", "./hello2", "ls"] },
      },
    ],
    notes: [
      H("C in context"),
      P("C was created in the 1970s by Dennis Ritchie at Bell Labs. It is used for systems software (operating systems, embedded systems) and anything that needs to talk to hardware. There is no garbage collector: you decide where memory lives and when it goes away. C is statically typed, so every variable must have a type."),
      LIST([
        "<b>C89</b> (also called ANSI C) and <b>C99</b> are the standards you will meet most. Later standards exist (C11, C17). We compile with <code>-std=c11</code>.",
        "Arrays are handled through pointers, can be initialised where they are declared, and <code>sizeof</code> tells you how big things are.",
        "Dynamic data structures are built with <code>malloc()</code> (see the heap lesson).",
      ]),
      H("Memory in one paragraph"),
      P("Programs see <b>virtual memory</b>, an abstraction that is always bigger than the real RAM. The same layout is used for most programs, in order of allocation: code, static/global, heap, stack. When you print an address with <code>printf(\"%p\", &number)</code> you see a virtual address, never a physical one. Everything a program does depends on three things: the right values were copied into memory, using the right addresses, at the right time. The CPU runs a fetch, decode, execute cycle while a program counter walks along the instructions. The memory lessons cover all of this in detail."),
      H("From source to program"),
      P("Programs are translated by other programs into different forms. There are four phases."),
      TABLE(["Phase", "Tool", "What it does"], [
        ["Preprocessing", "cpp", "Handles every line that starts with <code>#</code>. For example <code>#include &lt;stdio.h&gt;</code> is replaced by the contents of that header."],
        ["Compilation", "cc1", "Translates the text into an assembly-language program."],
        ["Assembly", "as", "Translates assembly into machine instructions and packages them as a relocatable object file (<code>.o</code>)."],
        ["Linking", "ld", "Merges the <code>.o</code> files (and library code) into the one executable."],
      ]),
      P("You rarely run those tools yourself. <code>gcc</code> (or <code>clang</code>) drives all of them. The compiler pipeline lesson later returns to this."),
      H("Compiling and running"),
      CODE(raw`
$ gcc -o hello_world hello_world.c
$ clang -o hello_world hello_world.c
$ ./hello_world
`, "sh"),
      P("<code>-o</code> names the output file. Without it the program is called <code>a.out</code>. The <code>./</code> in front of the name says to run the file in the current directory, because the current directory is not on your <code>PATH</code>."),
      CODE(raw`
$ gcc -std=c11 -Wall -o prog prog.c
$ gcc -o my_program my_program.c -lm
`, "sh"),
      LIST([
        "<code>-Wall</code> turns on all the common compiler warnings. Treat each warning as a bug to fix.",
        "<code>-std=c11</code> selects the language standard.",
        "<code>-lm</code> links the maths library. If functions such as <code>sqrt</code> or <code>pow</code> are reported as undefined, add <code>-lm</code> at the end of the command.",
      ]),
      H("Command line arguments"),
      P("<code>main</code> can be declared as <code>int main(int argc, char *argv[])</code>. <code>argc</code> is the number of arguments including the program name. <code>argv</code> is an array of strings."),
      LIST([
        "<code>argv[0]</code> holds the name the program was started with, such as <code>./hello_world</code>.",
        "Every element of <code>argv</code> is a string, even if the user typed a number. Converting text to a number needs a function such as <code>atoi</code> (see the arrays lesson).",
        "The first real argument is <code>argv[1]</code>, which is why the loop in the brief starts at 1.",
      ]),
      P("The value <code>main</code> returns becomes the exit status of the process. By convention 0 is success and anything else is failure. The shell stores it in <code>$?</code>."),
      H("Reading input"),
      P("Reading a string with <code>scanf</code> works only if you give a width so the input cannot overflow the buffer:"),
      CODE(raw`
char name[100];
printf("What is your name ?");
scanf("%99s", name);
`),
      P("The width 99 leaves room for the terminating null byte. Even so, <code>scanf</code> is not recommended by the manual or the style guide: it stops at whitespace, and forgetting the width lets the input overrun the buffer, overwrite other variables or create a security hole. <code>scanf</code> returns the number of items it matched and assigned. The preferred way to read a line is <code>fgets</code>:"),
      CODE(raw`
#include <stdio.h>

int main() {
    char text[100];
    fgets(text, 100, stdin);
    printf("%s", text);
    return 0;
}
`),
      P("<code>fgets(buffer, size, stream)</code> reads at most <code>size - 1</code> characters, stops after a newline (which it keeps), and adds the null byte. The types lesson drills this."),
      H("Good habits shown by the examples"),
      LIST([
        "C99 allows variable length arrays, but it is still considered bad practice. Use a fixed size or the heap.",
        "Re-typing and recompiling many files by hand does not scale. Build tools such as <code>make</code> do it for you (see the Makefiles lesson).",
      ]),
      NOTE("<b>Correction:</b> some copies of the notes include <code>&lt;bits/stdc++.h&gt;</code> in C programs. That header is a C++ one and does not exist for C. In C, <code>atoi</code> comes from <code>&lt;stdlib.h&gt;</code> and <code>printf</code> from <code>&lt;stdio.h&gt;</code>. Forgetting a header gives an &quot;implicit declaration&quot; warning with <code>-Wall</code>."),
      QUIZ("c1-argc", "A program is started as <code>./prog 7 apples</code>. What are <code>argc</code> and <code>argv[2]</code>?", ["argc is 2, argv[2] is \"apples\"", "argc is 3, argv[2] is \"apples\"", "argc is 3, argv[2] is \"7\"", "argc is 2, argv[2] is out of range"], 1, "The program name counts: argv[0] is ./prog, argv[1] is \"7\" and argv[2] is \"apples\", so argc is 3. Every element is a string, so \"7\" is text, not a number."),
      QUIZ("c1-phase", "Which phase turns assembly into machine instructions?", ["Preprocessing", "Compilation", "Assembly", "Linking"], 2, "The assembler (as) does that and writes an object file. Linking then merges object files into one executable."),
    ],
  });

  // ------------------------------------------------------------------ c2
  add({
    id: "c2", slug: "types", title: "Types, sizeof and printf", ref: "Tutorial 2, Tutorial 3",
    brief: [
      P("Every C variable has a type, and the type decides how many bytes it takes. <code>sizeof</code> reports that size in bytes. It is an operator, not a function, and it is worked out when the program is compiled. Its result has type <code>size_t</code>, so print it with <code>%zu</code>."),
      P("<code>printf</code> turns values into text using format specifiers. Between the <code>%</code> and the letter you can add flags, a width and a precision: <code>%5d</code>, <code>%-5d</code>, <code>%05d</code>, <code>%.2f</code>."),
      CODE(raw`
printf("%d %c %x %.2f %zu\n", 65, 65, 255, 3.14159, sizeof(int));
`),
      CODE(raw`65 A ff 3.14 4`, "out"),
      P("Missions are in <code>~/work/types/</code>."),
    ],
    missions: [
      {
        id: "sizes", title: "Print a sizes table",
        text: "Make <code>sizes.c</code> print one line per type in the form <code>name: bytes</code> for <code>char</code>, <code>short</code>, <code>int</code>, <code>long</code>, <code>float</code>, <code>double</code> and <code>void*</code>, in that order, using <code>sizeof</code>.",
        files: { "sizes.c": raw`#include <stdio.h>

int main(void) {
    return 0;
}
` },
        hint: "<code>printf(\"int: %zu\\n\", sizeof(int));</code> and so on. For the pointer use <code>sizeof(void *)</code>.",
        check: (sh, w) => cases(w, "sizes.c", [[{}, "char: 1\nshort: 2\nint: 4\nlong: 8\nfloat: 4\ndouble: 8\nvoid*: 8\n"]]) &&
          (w.read("sizes.c").match(/sizeof/g) || []).length >= 7,
        solution: {
          files: { "sizes.c": raw`#include <stdio.h>

int main(void) {
    printf("char: %zu\n", sizeof(char));
    printf("short: %zu\n", sizeof(short));
    printf("int: %zu\n", sizeof(int));
    printf("long: %zu\n", sizeof(long));
    printf("float: %zu\n", sizeof(float));
    printf("double: %zu\n", sizeof(double));
    printf("void*: %zu\n", sizeof(void *));
    return 0;
}
` }, cmds: ["gcc -Wall -o sizes sizes.c", "./sizes"]
        },
      },
      {
        id: "fgets", title: "Echo a line with fgets",
        text: "Make <code>echo.c</code> read one line with <code>fgets</code>, remove the trailing newline if there is one, and print <code>text (N chars)</code>. For the input <code>hello world</code> it prints <code>hello world (11 chars)</code>.",
        files: { "echo.c": raw`#include <stdio.h>
#include <string.h>

int main(void) {
    char text[100];
    return 0;
}
` },
        hint: "<code>strlen</code> counts the newline too. The last character is only a newline if the line had one, so test for it before you remove it. The input may end without a newline.",
        check: (sh, w) => cases(w, "echo.c", [
          [{ stdin: "hello world\n" }, "hello world (11 chars)\n"],
          [{ stdin: "hi\n" }, "hi (2 chars)\n"],
          [{ stdin: "abc" }, "abc (3 chars)\n"],
          [{ stdin: "\n" }, " (0 chars)\n"],
        ]) && has(w, "echo.c", /fgets\s*\(/),
        solution: {
          files: { "echo.c": raw`#include <stdio.h>
#include <string.h>

int main(void) {
    char text[100];
    if (fgets(text, 100, stdin) == NULL) {
        return 1;
    }
    size_t n = strlen(text);
    if (n > 0 && text[n - 1] == '\n') {
        text[n - 1] = '\0';
        n--;
    }
    printf("%s (%zu chars)\n", text, n);
    return 0;
}
` }, cmds: ["gcc -Wall -o echo echo.c", "echo hello world | ./echo"]
        },
      },
      {
        id: "average", title: "Fix the integer division",
        text: "<code>average.c</code> takes two integers as arguments and prints their average with two decimals, but <code>7 2</code> gives <code>3.00</code> instead of <code>3.50</code>. Fix it without changing the variables' types.",
        files: { "average.c": raw`#include <stdio.h>
#include <stdlib.h>

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int sum = atoi(argv[1]);
    int n = atoi(argv[2]);
    double avg = sum / n;
    printf("%.2f\n", avg);
    return 0;
}
` },
        hint: "The division happens before the result is stored in a <code>double</code>. Cast one operand first.",
        check: (sh, w) => cases(w, "average.c", [
          [{ args: ["7", "2"] }, "3.50\n"], [{ args: ["10", "4"] }, "2.50\n"], [{ args: ["9", "3"] }, "3.00\n"], [{ args: ["1", "3"] }, "0.33\n"],
        ]) && has(w, "average.c", /int\s+sum/) && has(w, "average.c", /int\s+n\b/),
        solution: {
          files: { "average.c": raw`#include <stdio.h>
#include <stdlib.h>

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int sum = atoi(argv[1]);
    int n = atoi(argv[2]);
    double avg = (double)sum / n;
    printf("%.2f\n", avg);
    return 0;
}
` }, cmds: ["gcc -Wall -o average average.c", "./average 7 2"]
        },
      },
      {
        id: "table", title: "Format a table",
        text: "Make <code>table.c</code> print a header and three rows with fixed-width columns: the ID padded with zeros to 3 digits, the name left-aligned in 15 characters, the score right-aligned in 6 characters with 2 decimals. The expected output is in <code>expected.txt</code>.",
        files: {
          "table.c": raw`#include <stdio.h>

int main(void) {
    printf("ID Name Score\n");
    printf("%d %s %f\n", 1, "Bryan Cantrill", 99.45);
    printf("%d %s %f\n", 12, "Ada Lovelace", 100.0);
    printf("%d %s %f\n", 7, "Alan Turing", 8.5);
    return 0;
}
`,
          "expected.txt": "ID  Name            Score\n001 Bryan Cantrill   99.45\n012 Ada Lovelace    100.00\n007 Alan Turing       8.50\n",
        },
        hint: "Header: <code>%-3s %-15s %6s</code>. Rows: <code>%03d %-15s %6.2f</code>.",
        check: (sh, w) => cases(w, "table.c", [[{}, "ID  Name            Score\n001 Bryan Cantrill   99.45\n012 Ada Lovelace    100.00\n007 Alan Turing       8.50\n"]]),
        solution: {
          files: { "table.c": raw`#include <stdio.h>

int main(void) {
    printf("%-3s %-15s %5s\n", "ID", "Name", "Score");
    printf("%03d %-15s %6.2f\n", 1, "Bryan Cantrill", 99.45);
    printf("%03d %-15s %6.2f\n", 12, "Ada Lovelace", 100.0);
    printf("%03d %-15s %6.2f\n", 7, "Alan Turing", 8.5);
    return 0;
}
` }, cmds: ["gcc -Wall -o table table.c", "./table | diff - expected.txt"]
        },
      },
      {
        id: "formats", title: "Format drills",
        text: "Make <code>formats.c</code> print exactly the lines in the comment, using the given variables and the right specifier each time.",
        files: { "formats.c": raw`#include <stdio.h>

int main(void) {
    int n = 255;
    char c = 'A';
    double pi = 3.14159265;
    /* expected output:
    dec: 255
    hex: ff
    HEX: 0XFF
    char: A
    code: 65
    pi: 3.14
    width: [  255]
    left: [255  ]
    zero: 00255
    size: 4
    */
    return 0;
}
` },
        hint: "<code>%x</code>, <code>%#X</code>, <code>%c</code>, <code>%d</code> applied to a char, <code>%.2f</code>, <code>%5d</code>, <code>%-5d</code>, <code>%05d</code>, <code>%zu</code> with <code>sizeof(n)</code>.",
        check: (sh, w) => cases(w, "formats.c", [[{}, "dec: 255\nhex: ff\nHEX: 0XFF\nchar: A\ncode: 65\npi: 3.14\nwidth: [  255]\nleft: [255  ]\nzero: 00255\nsize: 4\n"]]) &&
          has(w, "formats.c", /printf[^;]*\bn\b/),
        solution: {
          files: { "formats.c": raw`#include <stdio.h>

int main(void) {
    int n = 255;
    char c = 'A';
    double pi = 3.14159265;
    printf("dec: %d\n", n);
    printf("hex: %x\n", n);
    printf("HEX: %#X\n", n);
    printf("char: %c\n", c);
    printf("code: %d\n", c);
    printf("pi: %.2f\n", pi);
    printf("width: [%5d]\n", n);
    printf("left: [%-5d]\n", n);
    printf("zero: %05d\n", n);
    printf("size: %zu\n", sizeof(n));
    return 0;
}
` }, cmds: ["gcc -Wall -o formats formats.c", "./formats"]
        },
      },
    ],
    notes: [
      H("Basic types and their sizes"),
      P("On the 64-bit Linux machine used in this course:"),
      TABLE(["Type", "Bytes", "Notes"], [
        ["<code>char</code>", "1", "one character, or a small integer"],
        ["<code>short</code>", "2", ""],
        ["<code>int</code>", "4", ""],
        ["<code>long</code>", "8", "4 bytes on a 32-bit system"],
        ["<code>float</code>", "4", ""],
        ["<code>double</code>", "8", ""],
        ["any pointer", "8", "4 on a 32-bit system"],
      ]),
      CODE(raw`
#include <stdio.h>

int main(void) {
    printf("The sizeof int datatype is %zu\n", sizeof(int));        // 4
    printf("The sizeof float datatype is %zu\n", sizeof(float));    // 4
    printf("The sizeof double datatype is %zu\n", sizeof(double));  // 8
    printf("The sizeof char datatype is %zu\n", sizeof(char));      // 1
    return 0;
}
`),
      NOTE("<b>Correction:</b> the notes print sizes with <code>%ld</code>. <code>sizeof</code> yields a <code>size_t</code>, which is unsigned, and the correct specifier is <code>%zu</code>. <code>%ld</code> usually works on a 64-bit system but is a mismatch that <code>-Wall</code> can warn about."),
      P("<code>sizeof</code> always answers in bytes. It is a <b>unary operator</b>, not a function, so <code>sizeof x</code> and <code>sizeof(x)</code> are both valid. It is evaluated at compile time."),
      H("The size of an address"),
      CODE(raw`
#include <stdio.h>

int main(void) {
    int a = 10;
    printf("The value %d is stored @ %p & this address is of size %zu\n", a, (void *)&a, sizeof(&a));
    return 0;
}
`),
      CODE(raw`The value 10 is stored @ 0x7ffc71f8f1e4 & this address is of size 8`, "out"),
      P("The address printed by <code>%p</code> is a virtual address and changes from run to run. An address is 8 bytes on a 64-bit machine, 4 bytes on a 32-bit machine (which can address about 4 GB, or 2 to the power 32 bytes). Pointers are unsigned numbers. <code>void</code> has no size in standard C, but <code>sizeof(void *)</code> is the size of an address, 8."),
      H("sizeof and arrays"),
      LIST([
        "<code>int array[5] = {1, 2, 3};</code> has 5 elements. The declared size on the left decides; the missing elements are set to 0.",
        "<code>char s[] = \"he\";</code> has 3 bytes, because a string literal carries a terminating <code>\\0</code>. But <code>char s[] = {'h', 'e'};</code> has only 2 bytes and is <b>not</b> a string: arrays do not store a null character unless you supply it or initialise from a string literal.",
        "<code>strlen(\"1234\")</code> is 4: it does not count the null byte. <code>sizeof(\"1234\")</code> is 5.",
      ]),
      NOTE("<b>Correction:</b> the notes write <code>sizeof({'h','e'}) = 2</code>. A bare brace list is not an expression in C. They mean an array declared as <code>char a[] = {'h','e'}</code>, whose <code>sizeof</code> is 2."),
      H("sizeof of an array versus a pointer"),
      P("Predictions go wrong here. Work it out before you read the answer."),
      CODE(raw`
#include <stdio.h>

int main(void) {
    const char * ptr = "hello";
    const char array[] = "hello";

    printf("%zu %zu\n", sizeof(ptr), sizeof(array));
    printf("%zu %zu\n", sizeof(*ptr), sizeof(&array));
    return 0;
}
`),
      CODE(raw`
8 6
1 8
`, "out"),
      LIST([
        "<code>sizeof(ptr)</code> is 8: <code>ptr</code> is a pointer, whatever it points at.",
        "<code>sizeof(array)</code> is 6: five letters plus the null byte. The array variable knows its full size where it is declared.",
        "<code>sizeof(*ptr)</code> is 1: dereferencing a <code>const char *</code> gives a <code>char</code>. With an <code>int *</code> it would be 4. It is not about strings: it is the size of whatever the pointer points to.",
        "<code>sizeof(&amp;array)</code> is 8: the address of the array is an address.",
      ]),
      QUIZ("c2-sizeof", "What does <code>printf(\"%zu %zu\", sizeof(p), sizeof(*p));</code> print when <code>int x[3]; int *p = x;</code>?", ["12 4", "8 4", "8 12", "4 4"], 1, "p is a pointer, 8 bytes on a 64-bit machine. *p is an int, 4 bytes. The array's 12 bytes only show up if you ask sizeof(x)."),
      H("Arrays forget their size"),
      P("C only knows a variable is an array at the place where it was declared. Outside that scope, for example when you pass it to a function, you just get a pointer to the first element. This is called <b>decay</b>. A function that receives the array must also receive its length. This is a huge source of bugs, and the same applies to the buffer you give <code>scanf</code> or <code>fgets</code>: a <code>char[20]</code> becomes a <code>char *</code> with no length information."),
      H("Casting and integer division"),
      P("Dividing two ints gives an int: the fractional part is thrown away before anything is stored. Assigning the result to a <code>double</code> does not bring it back, because the left-hand side does not change how the right-hand side is evaluated."),
      CODE(raw`
int sum = 7, n = 2;
double wrong = sum / n;           // 3.0
double right = (double)sum / n;   // 3.5, n is converted to double as well
`),
      P("A cast such as <code>(double)sum</code> converts one value to another type. Once one operand of an arithmetic operator is a double, the other is converted to match."),
      H("Reading input safely"),
      P("Use <code>fgets</code>. It only reads one line (up to and including the newline), so inside a loop it can read a whole input:"),
      CODE(raw`
#include <stdio.h>
#include <string.h>
#define BUFFLEN 64

int main(void) {
    int len;
    char buf[BUFFLEN];
    while (fgets(buf, BUFFLEN, stdin) != NULL) {
        len = strlen(buf);
        printf("%d\n", len);
    }
    return 0;
}
`),
      P("<code>fgets</code> returns <code>NULL</code> at end of input. The count printed includes the newline, unless the last line had none. Compare this with <code>scanf(\"%99s\", name)</code>: <code>scanf</code> returns the number of items matched, and without a width specifier on <code>%s</code> it can overflow the buffer."),
      H("printf formats"),
      TABLE(["Specifier", "Meaning", "Example output"], [
        ["<code>%d</code>", "int in decimal", "<code>255</code>"],
        ["<code>%x</code>, <code>%X</code>", "unsigned int in hexadecimal", "<code>ff</code>, <code>FF</code>"],
        ["<code>%c</code>", "one character", "<code>A</code>"],
        ["<code>%s</code>", "string (stops at the null byte)", "<code>rowing</code>"],
        ["<code>%f</code>", "double", "<code>3.141593</code>"],
        ["<code>%p</code>", "pointer, as a virtual address", "<code>0x7ffc71f8f1e4</code>"],
        ["<code>%zu</code>", "size_t, such as the result of sizeof", "<code>8</code>"],
        ["<code>%%</code>", "a literal percent sign", "<code>%</code>"],
      ]),
      P("Between <code>%</code> and the letter, you can add modifiers:"),
      LIST([
        "A width pads to at least that many characters: <code>%5d</code> right-aligns, <code>%-5d</code> left-aligns, <code>%05d</code> pads with zeros.",
        "<code>%.2f</code> rounds to 2 decimal places.",
        "<code>%#x</code> adds the <code>0x</code> prefix.",
      ]),
      CODE(raw`printf("%-3s %-15s %-5s\n", "ID", "Name", "Score");`),
      P("<code>-3</code> makes the ID column 3 characters wide, left-aligned, the name column 15, and the score column 5. Use <code>man ascii</code> to see the numeric value of each character, which is what <code>%d</code> prints for a char."),
      H("Converting text to numbers"),
      CODE(raw`
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    printf("%d\n", atoi(""));
    printf("%d\n", atoi("0"));
    printf("%d\n", atoi("0123"));
    printf("%d\n", atoi("1234"));
    printf("%d\n", atoi("-1234"));
    return 0;
}
`),
      CODE(raw`
0
0
123
1234
-1234
`, "out"),
      P("<code>atoi</code> returns 0 when there is nothing to convert, and cannot tell you that it failed. Writing your own is in the arrays lesson."),
    ],
  });

  // ------------------------------------------------------------------ c3
  add({
    id: "c3", slug: "pointers", title: "Pointers", ref: "Tutorial 2, Lecture 2",
    brief: [
      P("A pointer is a variable whose value is an address. Nothing more. <code>&amp;x</code> gives the address of <code>x</code>, and <code>*p</code> follows the pointer to the value it points at. C passes arguments by value, so to let a function change the caller's variable you pass its address."),
      DIAGRAM("pointer-picture"),
      CODE(raw`
int x = 5;
int *p = &x;
*p = 7;
printf("%d %d\n", x, *p);
`),
      CODE(raw`7 7`, "out"),
      P("Step through the next two traces, then do the missions in <code>~/work/pointers/</code>."),
      STEP("pointers", () => g.TRACES.pointers(), "A pointer holds the address of x. Writing through it changes x."),
    ],
    missions: [
      {
        id: "swap", title: "Write swap",
        text: "<code>swap.c</code> reads two integers from its arguments and prints them swapped. Write <code>swap(int *a, int *b)</code> so that it really swaps the caller's variables. <code>./swap 5 9</code> prints <code>9 5</code>.",
        files: { "swap.c": raw`#include <stdio.h>
#include <stdlib.h>

void swap(int *a, int *b) {
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int a = atoi(argv[1]);
    int b = atoi(argv[2]);
    swap(&a, &b);
    printf("%d %d\n", a, b);
    return 0;
}
` },
        hint: "You need a temporary variable to hold one value while you overwrite it. Use <code>*a</code> and <code>*b</code>.",
        check: (sh, w) => cases(w, "swap.c", [[{ args: ["5", "9"] }, "9 5\n"], [{ args: ["-1", "4"] }, "4 -1\n"], [{ args: ["3", "3"] }, "3 3\n"]]) &&
          builds(w, "swap.c", ["-Wall"]),
        solution: {
          files: { "swap.c": raw`#include <stdio.h>
#include <stdlib.h>

void swap(int *a, int *b) {
    int temp = *a;
    *a = *b;
    *b = temp;
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int a = atoi(argv[1]);
    int b = atoi(argv[2]);
    swap(&a, &b);
    printf("%d %d\n", a, b);
    return 0;
}
` }, cmds: ["gcc -Wall -o swap swap.c", "./swap 5 9"]
        },
      },
      {
        id: "order", title: "Fix the copies bug",
        text: "<code>order.c</code> should put the smaller number first, but <code>./order 9 4</code> prints <code>9 4</code>: the function only reorders its own copies. Repair it so the output is <code>4 9</code>.",
        files: { "order.c": raw`#include <stdio.h>
#include <stdlib.h>

void order(int a, int b) {
    if (a > b) {
        int t = a;
        a = b;
        b = t;
    }
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int x = atoi(argv[1]);
    int y = atoi(argv[2]);
    order(x, y);
    printf("%d %d\n", x, y);
    return 0;
}
` },
        hint: "Change the parameters to pointers, the body to use <code>*a</code> and <code>*b</code>, and the call to pass addresses.",
        check: (sh, w) => cases(w, "order.c", [[{ args: ["9", "4"] }, "4 9\n"], [{ args: ["2", "7"] }, "2 7\n"], [{ args: ["5", "5"] }, "5 5\n"], [{ args: ["-3", "-8"] }, "-8 -3\n"]]) &&
          has(w, "order.c", /order\s*\(\s*&\s*x\s*,\s*&\s*y\s*\)/),
        solution: {
          files: { "order.c": raw`#include <stdio.h>
#include <stdlib.h>

void order(int *a, int *b) {
    if (*a > *b) {
        int t = *a;
        *a = *b;
        *b = t;
    }
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int x = atoi(argv[1]);
    int y = atoi(argv[2]);
    order(&x, &y);
    printf("%d %d\n", x, y);
    return 0;
}
` }, cmds: ["gcc -Wall -o order order.c", "./order 9 4"]
        },
      },
      {
        id: "ptrptr", title: "Pointer to pointer",
        text: "In <code>ptrptr.c</code>, use <code>pp</code> (and only <code>pp</code>) to set <code>num</code> to 42, then to make <code>p</code> point at <code>other</code>. The program should print <code>num=42 other=7 *p=7</code>.",
        files: { "ptrptr.c": raw`#include <stdio.h>

int main(void) {
    int num = 5;
    int other = 7;
    int *p = &num;
    int **pp = &p;
    /* set num to 42 through pp */
    /* make p point at other through pp */
    printf("num=%d other=%d *p=%d\n", num, other, *p);
    return 0;
}
` },
        hint: "<code>**pp</code> is the int. <code>*pp</code> is the pointer <code>p</code> itself.",
        check: (sh, w) => cases(w, "ptrptr.c", [[{}, "num=42 other=7 *p=7\n"]]) && has(w, "ptrptr.c", /\*\*\s*pp\s*=\s*42/) && has(w, "ptrptr.c", /\*\s*pp\s*=\s*&\s*other/),
        solution: {
          files: { "ptrptr.c": raw`#include <stdio.h>

int main(void) {
    int num = 5;
    int other = 7;
    int *p = &num;
    int **pp = &p;
    **pp = 42;
    *pp = &other;
    printf("num=%d other=%d *p=%d\n", num, other, *p);
    return 0;
}
` }, cmds: ["gcc -Wall -o ptrptr ptrptr.c", "./ptrptr"]
        },
      },
      {
        id: "addr", title: "Addresses and steps",
        text: "Make <code>addr.c</code> print <code>x at ADDRESS</code> using <code>%p</code>, the size of an address as <code>address size: N</code>, and how many bytes apart two neighbouring array elements are: <code>int step</code>, <code>double step</code> and <code>char step</code>. Compute the steps from real addresses, do not type the numbers.",
        files: { "addr.c": raw`#include <stdio.h>

int main(void) {
    int x = 5;
    int ia[3];
    double da[3];
    char ca[3];
    return 0;
}
` },
        hint: "Cast to <code>char *</code> before subtracting: <code>(char *)&amp;ia[1] - (char *)&amp;ia[0]</code> is a count of bytes. Cast the result to <code>long</code> and print it with <code>%ld</code>. Use <code>(void *)&amp;x</code> for <code>%p</code>.",
        check: (sh, w) => {
          const r = R(w, "addr.c");
          return r.status === 0 && /^x at 0x[0-9a-f]+$/m.test(r.out) && /^address size: 8$/m.test(r.out) && /^int step: 4$/m.test(r.out) &&
            /^double step: 8$/m.test(r.out) && /^char step: 1$/m.test(r.out) && has(w, "addr.c", /%p/) && has(w, "addr.c", /\(\s*char\s*\*\s*\)/);
        },
        solution: {
          files: { "addr.c": raw`#include <stdio.h>

int main(void) {
    int x = 5;
    int ia[3];
    double da[3];
    char ca[3];
    printf("x at %p\n", (void *)&x);
    printf("address size: %zu\n", sizeof(&x));
    printf("int step: %ld\n", (long)((char *)&ia[1] - (char *)&ia[0]));
    printf("double step: %ld\n", (long)((char *)&da[1] - (char *)&da[0]));
    printf("char step: %ld\n", (long)((char *)&ca[1] - (char *)&ca[0]));
    return 0;
}
` }, cmds: ["gcc -Wall -o addr addr.c", "./addr"]
        },
      },
      {
        id: "larger", title: "Return a pointer",
        text: "Write <code>larger</code> in <code>larger.c</code>: it takes two <code>int *</code> and returns the pointer to the bigger value (the first one if equal). <code>main</code> then sets the bigger variable to 0. <code>./larger 3 8</code> prints <code>3 0</code>.",
        files: { "larger.c": raw`#include <stdio.h>
#include <stdlib.h>

int *larger(int *a, int *b) {
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int x = atoi(argv[1]);
    int y = atoi(argv[2]);
    *larger(&x, &y) = 0;
    printf("%d %d\n", x, y);
    return 0;
}
` },
        hint: "Return <code>a</code> or <code>b</code> themselves, not <code>*a</code> or <code>*b</code>.",
        check: (sh, w) => cases(w, "larger.c", [[{ args: ["3", "8"] }, "3 0\n"], [{ args: ["9", "4"] }, "0 4\n"], [{ args: ["-2", "-7"] }, "0 -7\n"]]),
        solution: {
          files: { "larger.c": raw`#include <stdio.h>
#include <stdlib.h>

int *larger(int *a, int *b) {
    if (*a >= *b) {
        return a;
    }
    return b;
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int x = atoi(argv[1]);
    int y = atoi(argv[2]);
    *larger(&x, &y) = 0;
    printf("%d %d\n", x, y);
    return 0;
}
` }, cmds: ["gcc -Wall -o larger larger.c", "./larger 3 8"]
        },
      },
    ],
    notes: [
      H("What a pointer is"),
      P("A pointer holds a value that is an address. That is all. Printing the pointer shows where the variable lives; dereferencing it with <code>*</code> gives the value at that address."),
      CODE(raw`
#include <stdio.h>

int main(void) {
    int x = 5;
    int* pointer;
    pointer = &x;
    printf("%p\n", (void *)pointer);
    printf("%d\n", *pointer);
    return 0;
}
`),
      CODE(raw`
0x7fff6fd6f62c
5
`, "out"),
      P("The address will differ on every machine and run. <code>*pointer</code> is said to <b>dereference</b> the pointer. You can also write through it:"),
      CODE(raw`
int x = 5;
int* pointer;
pointer = &x;
*pointer = 7;
printf("%p\n", (void *)pointer);   // 0x7fff7a917b3c
printf("%d\n", *pointer);          // 7
printf("%d\n", x);                 // 7
`),
      H("The operators"),
      TABLE(["Operator", "Names", "Meaning"], [
        ["<code>&amp;x</code>", "address-of, reference", "the address of <code>x</code>"],
        ["<code>*p</code>", "dereference, indirection", "the value at the address in <code>p</code>"],
      ]),
      NOTE("Both symbols are overloaded. <code>&amp;</code> is also bitwise AND and <code>*</code> is also multiplication. The compiler decides which from the operands: unary (one operand) means address or dereference, binary (two operands) means AND or multiply."),
      P("Reading declarations: <code>float * amt;</code> declares a pointer called <code>amt</code> to a float. <code>int ** tricky;</code> declares a pointer called <code>tricky</code> to a pointer to an int. Carrying out one step of indirection through a pointer is called single indirection, and through a pointer to a pointer, double indirection."),
      H("Why pointers: swapping"),
      P("C is call by value. A function gets copies of its arguments, so changing them does not touch the caller's variables. Give the function the addresses instead."),
      CODE(raw`
#include <stdio.h>

void swap(int *a, int *b) {
    int temp;
    temp = *a;
    *a = *b;
    *b = temp;
}

int main(void) {
    int a = 2;
    int b = 3;
    swap(&a, &b);
    printf("%d %d\n", a, b);
    return 0;
}
`),
      CODE(raw`3 2`, "out"),
      STEP("swap", () => g.TRACES.swap(), "Pass by value copies the numbers; passing addresses lets swap change the caller's variables."),
      H("Pointers to pointers"),
      CODE(raw`
#include <stdio.h>

int main(void) {
    int num = 5;
    int* pointer_to_num;
    pointer_to_num = &num;
    int** pointer_to_pointer;
    pointer_to_pointer = &pointer_to_num;
    printf("The integer %d is pointed to by %p which is pointed to by %p.\n",
           num, (void *)pointer_to_num, (void *)pointer_to_pointer);
    printf("We can dereference the pointer to integer, to get integer, %d.\n", *pointer_to_num);
    printf("We can dereference a pointer to the pointer of an integer, to get an integer, %d.\n",
           **pointer_to_pointer);
    return 0;
}
`),
      CODE(raw`
The integer 5 is pointed to by 0x7ffdcba54d94 which is pointed to by 0x7ffdcba54d98.
We can dereference the pointer to integer, to get integer, 5.
We can dereference a pointer to the pointer of an integer, to get an integer, 5.
`, "out"),
      P("A second example with names from the notes:"),
      CODE(raw`
int ** tricky;
int cat = 16;
int * cat_ptr = &cat;
tricky = &cat_ptr;
printf("%d\n", cat);        // 16
printf("%p\n", (void *)cat_ptr);    // 0x7ffd1cf336f4
printf("%p\n", (void *)tricky);     // 0x7ffd1cf336f8
printf("%d\n", *cat_ptr);   // 16
printf("%d\n", **tricky);   // 16
`),
      NOTE("<b>Correction:</b> the notes remark that <code>cat_ptr</code> and <code>tricky</code> are consecutive in memory with a step of 4 for an int. The printed addresses are those of the <i>variables that were pointed to</i>, and which variable sits where on the stack is the compiler's choice. Do not rely on neighbouring variables being in any order. Pointer variables themselves are 8 bytes, not 4. What is guaranteed is that the elements of one array are consecutive."),
      P("<code>int **data</code> can mean any of these, depending on how it is used: a pointer to one pointer to an int; an array of addresses that each point to a single int; an address that points to one array of ints; or an array of addresses that point to arrays of ints (a table of rows)."),
      H("Pointer sizes"),
      LIST([
        "32-bit architecture: pointers are 32 bits (4 bytes), so they can address 2 to the power 32 bytes, about 4 GB.",
        "64-bit architecture: pointers are 64 bits (8 bytes), a vastly larger address space.",
        "<code>sizeof(void *)</code> is 8 on our machine. <code>void</code> itself has no size in standard C (some compilers treat <code>sizeof(void)</code> as 1, but do not rely on it).",
        "Pointers are unsigned numbers.",
      ]),
      QUIZ("c3-deref", "<code>int a = 1, b = 2; int *p = &a; int *q = &b; *p = *q; b = 9;</code> What are a and b now?", ["a is 1, b is 9", "a is 2, b is 9", "a is 9, b is 9", "a is 2, b is 2"], 1, "*p = *q copies the value of b (2) into a, because p points at a. It copies the value, not the pointer, so changing b afterwards does not affect a."),
      WARN("A pointer is only as good as the thing it points at. Never return the address of a local variable: the stack frame is gone when the function returns. Also never dereference a pointer that has not been set (an uninitialised pointer, or <code>NULL</code>). The stack and heap lessons show what happens."),
      STEP("pointers2", () => g.TRACES.pointers(), "The same trace again: watch the address stored in p, and what changes when you write through it."),
    ],
  });

  // ------------------------------------------------------------------ c4
  add({
    id: "c4", slug: "arrays", title: "Arrays, strings and pointer arithmetic", ref: "Tutorial 2, Lecture 2",
    brief: [
      P("An array is a run of equally sized elements in <b>consecutive</b> memory. A string is a <code>char</code> array that ends in a null byte, <code>\\0</code>, which is the value 0, not the character <code>'0'</code>. So <code>char s[] = \"rowing\"</code> uses 7 bytes."),
      P("An array name becomes a pointer to its first element when used in most expressions, and adding to a pointer moves it by whole elements: <code>p + n</code> is the address <code>p</code> plus <code>n * sizeof(*p)</code>. That is how you walk a string."),
      DIAGRAM("string-literal-vs-array"),
      CODE(raw`
char string[] = "hello";
char *ptr = string;
while (*ptr != '\0') {
    printf("%c", *ptr);
    ptr++;
}
`),
      P("Missions are in <code>~/work/arrays/</code>."),
    ],
    missions: [
      {
        id: "atoi", title: "Write my_atoi",
        text: "Finish <code>my_atoi</code> in <code>myatoi.c</code> without calling <code>atoi</code> or <code>strtol</code>. It must handle a leading minus sign: <code>./myatoi -1234</code> prints <code>-1234</code>, and <code>0123</code> gives <code>123</code>.",
        files: { "myatoi.c": raw`#include <stdio.h>

int my_atoi(const char s[]) {
    return 0;
}

int main(int argc, char *argv[]) {
    if (argc < 2) return 1;
    printf("%d\n", my_atoi(argv[1]));
    return 0;
}
` },
        hint: "Loop until <code>s[i] == '\\0'</code>. Each digit is <code>s[i] - '0'</code>, and the running result becomes <code>res * 10 + digit</code>.",
        check: (sh, w) => cases(w, "myatoi.c", [
          [{ args: ["1234"] }, "1234\n"], [{ args: ["-1234"] }, "-1234\n"], [{ args: ["0123"] }, "123\n"],
          [{ args: ["0"] }, "0\n"], [{ args: ["7"] }, "7\n"], [{ args: ["-5"] }, "-5\n"],
        ]) && !has(w, "myatoi.c", /(^|[^_\w])(atoi|strtol)\s*\(/),
        solution: {
          files: { "myatoi.c": raw`#include <stdio.h>

int my_atoi(const char s[]) {
    int res = 0;
    if (s[0] == '-') {
        for (int i = 1; s[i] != '\0'; ++i) {
            res = res * 10 + s[i] - '0';
        }
        return res * (-1);
    } else {
        for (int i = 0; s[i] != '\0'; ++i) {
            res = res * 10 + s[i] - '0';
        }
        return res;
    }
}

int main(int argc, char *argv[]) {
    if (argc < 2) return 1;
    printf("%d\n", my_atoi(argv[1]));
    return 0;
}
` }, cmds: ["gcc -Wall -o myatoi myatoi.c", "./myatoi -1234"]
        },
      },
      {
        id: "reverse", title: "Reverse a string in place",
        text: "Write <code>reverse(char *s)</code> in <code>rev.c</code>. It reverses the string where it stands, without a second array. The program reads a line from stdin and prints it reversed.",
        files: { "rev.c": raw`#include <stdio.h>
#include <string.h>

void reverse(char *s) {
}

int main(void) {
    char buf[100];
    if (fgets(buf, sizeof buf, stdin) == NULL) return 1;
    size_t n = strlen(buf);
    if (n > 0 && buf[n - 1] == '\n') buf[n - 1] = '\0';
    reverse(buf);
    printf("%s\n", buf);
    return 0;
}
` },
        hint: "Swap the first and last characters, then move both ends inwards until they meet.",
        check: (sh, w) => cases(w, "rev.c", [
          [{ stdin: "hello\n" }, "olleh\n"], [{ stdin: "ab\n" }, "ba\n"], [{ stdin: "a\n" }, "a\n"],
          [{ stdin: "\n" }, "\n"], [{ stdin: "level up\n" }, "pu level\n"], [{ stdin: "abcde\n" }, "edcba\n"],
        ]),
        solution: {
          files: { "rev.c": raw`#include <stdio.h>
#include <string.h>

void reverse(char *s) {
    size_t i = 0;
    size_t j = strlen(s);
    if (j == 0) return;
    j--;
    while (i < j) {
        char t = s[i];
        s[i] = s[j];
        s[j] = t;
        i++;
        j--;
    }
}

int main(void) {
    char buf[100];
    if (fgets(buf, sizeof buf, stdin) == NULL) return 1;
    size_t n = strlen(buf);
    if (n > 0 && buf[n - 1] == '\n') buf[n - 1] = '\0';
    reverse(buf);
    printf("%s\n", buf);
    return 0;
}
` }, cmds: ["gcc -Wall -o rev rev.c", "echo hello | ./rev"]
        },
      },
      {
        id: "mystr", title: "Write strlen and strcpy",
        text: "Implement <code>my_strlen</code> and <code>my_strcpy</code> in <code>mystr.c</code> yourself, without calling the library versions. The program copies its first argument and prints <code>len=5 copy=hello</code>.",
        files: { "mystr.c": raw`#include <stdio.h>

size_t my_strlen(const char *s) {
    return 0;
}

char *my_strcpy(char *dst, const char *src) {
    return dst;
}

int main(int argc, char *argv[]) {
    char buf[100];
    if (argc < 2) return 1;
    my_strcpy(buf, argv[1]);
    printf("len=%zu copy=%s\n", my_strlen(buf), buf);
    return 0;
}
` },
        hint: "Copy characters until you have copied the <code>\\0</code> too. The length stops before it.",
        check: (sh, w) => cases(w, "mystr.c", [
          [{ args: ["hello"] }, "len=5 copy=hello\n"], [{ args: ["a"] }, "len=1 copy=a\n"], [{ args: ["rowing boat"] }, "len=11 copy=rowing boat\n"], [{ args: [""] }, "len=0 copy=\n"],
        ]) && !has(w, "mystr.c", /(^|[^_\w])(strlen|strcpy|strncpy|memcpy)\s*\(/),
        solution: {
          files: { "mystr.c": raw`#include <stdio.h>

size_t my_strlen(const char *s) {
    size_t n = 0;
    while (*s) {
        n++;
        s++;
    }
    return n;
}

char *my_strcpy(char *dst, const char *src) {
    char *start = dst;
    while ((*dst = *src) != '\0') {
        dst++;
        src++;
    }
    return start;
}

int main(int argc, char *argv[]) {
    char buf[100];
    if (argc < 2) return 1;
    my_strcpy(buf, argv[1]);
    printf("len=%zu copy=%s\n", my_strlen(buf), buf);
    return 0;
}
` }, cmds: ["gcc -Wall -o mystr mystr.c", "./mystr hello"]
        },
      },
      {
        id: "find", title: "Find a character with pointers",
        text: "Write <code>find_char</code> in <code>find.c</code>: it returns a pointer to the first occurrence of a character in a string, or <code>NULL</code>. <code>main</code> prints the offset, so <code>./find hello l</code> prints <code>2</code> and <code>./find hello z</code> prints <code>-1</code>.",
        files: { "find.c": raw`#include <stdio.h>

char *find_char(char *s, char c) {
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    char *p = find_char(argv[1], argv[2][0]);
    if (p == NULL) {
        printf("-1\n");
    } else {
        printf("%ld\n", (long)(p - argv[1]));
    }
    return 0;
}
` },
        hint: "Move <code>s</code> forward with <code>s++</code> and stop at <code>'\\0'</code>. Subtracting two pointers into the same array gives the number of elements between them.",
        check: (sh, w) => cases(w, "find.c", [
          [{ args: ["hello", "l"] }, "2\n"], [{ args: ["hello", "z"] }, "-1\n"], [{ args: ["hello", "h"] }, "0\n"],
          [{ args: ["hello", "o"] }, "4\n"], [{ args: ["", "a"] }, "-1\n"],
        ]),
        solution: {
          files: { "find.c": raw`#include <stdio.h>

char *find_char(char *s, char c) {
    while (*s) {
        if (*s == c) {
            return s;
        }
        s++;
    }
    return NULL;
}

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    char *p = find_char(argv[1], argv[2][0]);
    if (p == NULL) {
        printf("-1\n");
    } else {
        printf("%ld\n", (long)(p - argv[1]));
    }
    return 0;
}
` }, cmds: ["gcc -Wall -o find find.c", "./find hello l"]
        },
      },
      {
        id: "const", title: "Fix the const errors",
        text: "<code>constfix.c</code> does not compile because it writes through a <code>const char *</code> and reassigns a <code>char * const</code>. Fix the declarations so it compiles and prints <code>Rowing</code> then <code>owing</code>.",
        files: { "constfix.c": raw`#include <stdio.h>

int main(void) {
    char word[] = "rowing";
    const char *view = word;
    view[0] = 'R';
    printf("%s\n", word);
    char * const fixed = word;
    fixed = word + 1;
    printf("%s\n", fixed);
    return 0;
}
` },
        hint: "<code>const char *</code> protects the characters. <code>char * const</code> protects the pointer itself. Which of those do you want here?",
        check: (sh, w) => builds(w, "constfix.c", ["-Wall"]) && cases(w, "constfix.c", [[{}, "Rowing\nowing\n"]]),
        solution: {
          files: { "constfix.c": raw`#include <stdio.h>

int main(void) {
    char word[] = "rowing";
    char *view = word;
    view[0] = 'R';
    printf("%s\n", word);
    char *fixed = word;
    fixed = word + 1;
    printf("%s\n", fixed);
    return 0;
}
` }, cmds: ["gcc -Wall -o constfix constfix.c", "./constfix"]
        },
      },
      {
        id: "literal", title: "Fix the segfault",
        text: "<code>literal.c</code> crashes when it changes a letter. Repair it so it prints <code>rowZng 7</code>: the string with the fourth letter changed, and the size of the variable.",
        files: { "literal.c": raw`#include <stdio.h>

int main(void) {
    char *msg = "rowing";
    msg[3] = 'Z';
    printf("%s %zu\n", msg, sizeof(msg));
    return 0;
}
` },
        hint: "A string literal is read-only. You need your own writable copy of the characters. Notice what that does to <code>sizeof</code>.",
        check: (sh, w) => cases(w, "literal.c", [[{}, "rowZng 7\n"]]),
        solution: {
          files: { "literal.c": raw`#include <stdio.h>

int main(void) {
    char msg[] = "rowing";
    msg[3] = 'Z';
    printf("%s %zu\n", msg, sizeof(msg));
    return 0;
}
` }, cmds: ["gcc -Wall -o literal literal.c", "./literal"]
        },
      },
    ],
    notes: [
      H("Arrays"),
      P("In C an array is guaranteed to occupy consecutive positions in virtual memory. Arrays can be given a size, or have it worked out from the initialiser:"),
      CODE(raw`
char string[MAX];             // size from a constant
char string[] = "rowing";     // the compiler works out the size: 7, counting the \0
int array[5] = {1, 2, 3};     // 5 elements: 1 2 3 0 0
`),
      P("The element at index <code>i</code> is <code>*(a + i)</code>. To seek the <i>n</i>th element from a starting address:"),
      CODE(raw`
int *p = NULL;
int x[4];
p = x;
// *(p + 0)  *(p + 1)  *(p + 2)  *(p + 3)   are x[0] .. x[3]
`),
      P("The rule for pointer arithmetic: the address of <code>*(p + n)</code> is the address in <code>p</code> plus <code>sizeof(type) * n</code>. So <code>p + 2</code> for an <code>int *</code> is 8 bytes on, and for a <code>char *</code> it is 2 bytes on. Subtracting two pointers into the same array gives the number of elements between them."),
      H("Strings"),
      P("C has no string type. A string is an array of <code>char</code> whose last element is <code>'\\0'</code> (value 0, binary 0000 0000). That is not the ASCII digit <code>'0'</code>, which is 48. Run <code>man ascii</code> to see the codes. <code>string.h</code> offers functions such as <code>strlen</code>, <code>strcpy</code> and <code>strcmp</code>."),
      WARN("Arrays do not store a null character by default. <code>char a[] = {'h', 'e'}</code> is 2 bytes and is not a string. Only a string literal, or an explicit <code>'\\0'</code>, adds one. Passing such an array to <code>printf(\"%s\")</code> reads past its end."),
      H("Walking a string with a pointer"),
      CODE(raw`
#include <stdio.h>

int main(void) {
    char string[] = "hello";
    char * ptr = string;
    while (*ptr != '\0') {
        printf("%c", *ptr);
        ptr++;
    }
    printf("\n");
    return 0;
}
`),
      CODE(raw`hello`, "out"),
      P("<code>ptr = string</code> works because an array in an expression decays to the address of its first element. C treats 0 as false, so the loop can be shortened to <code>while (*str)</code>:"),
      CODE(raw`
while (*str) {
    printf("%c", *str);
    str++;
}
`),
      STEP("string", () => g.TRACES.stringWalk(), "A pointer walks along the characters until it reaches the null byte."),
      H("String literal or array?"),
      CODE(raw`
char *msg = "rowing";        // pointer to a literal that lives in read-only memory
char hobby[] = "rowing";     // a separate, writable array of 7 bytes
hobby[3] = 'Z';              // fine
msg[3] = 'Z';                // undefined behaviour: usually a segmentation fault
`),
      NOTE("<b>Correction:</b> the notes suggest that <code>hobby[3] = 'Z'</code> might change both strings because the compiler could share memory between equal literals. That is wrong. <code>char hobby[] = \"rowing\"</code> makes an independent writable <i>copy</i> on the stack, so changing it affects nothing else. The danger is the other form: <code>char *msg = \"rowing\"</code> only points at the literal in read-only memory, and writing through it is undefined behaviour (a segmentation fault on Linux). If two equal literals share storage, that is why you must not write to either. Use <code>const char *msg</code> so the compiler catches it."),
      TABLE(["", "<code>char *msg = \"rowing\"</code>", "<code>char hobby[] = \"rowing\"</code>"], [
        ["What it is", "a pointer variable (8 bytes)", "an array of 7 chars"],
        ["<code>sizeof</code>", "8", "7"],
        ["Write <code>x[3] = 'Z'</code>", "crash, read-only", "fine"],
        ["Reassign (<code>x = other</code>)", "fine, repoint it", "illegal: an array name is not a variable you can reassign"],
        ["<code>x + 1</code>", "pointer to the second letter", "pointer to the second letter"],
      ]),
      NOTE("<b>Correction:</b> the notes say you cannot index <code>msg[]</code> because it was initialised as a reference. You can: <code>msg[1]</code> is the same as <code>*(msg + 1)</code>, and reading is fine. It is writing that is forbidden. What you cannot do is <code>hobby += 1</code>, but you can do <code>msg = hobby + 1</code>, because <code>msg</code> is a variable and <code>hobby + 1</code> is just an address."),
      H("const and pointers"),
      CODE(raw`
const char *fileheader = "P1";
fileheader[1] = '3';          // ILLEGAL: the characters are fixed

char * const fileheader2 = "P1";
fileheader2 = "P3";           // ILLEGAL: the address is fixed
fileheader2[1] = '3';         // compiles, but the literal is read-only so it still crashes
`),
      P("Read the declaration by what sits next to <code>const</code>. Before the <code>*</code>: the value it points at is constant (<code>const char *</code>). After the <code>*</code>: the pointer is constant (<code>char * const</code>). With <code>char * const p = buffer</code> on a writable <code>buffer</code> you can change the characters but not the address. You can change a character at an index, but not the length of the string: that would change the allocation. <code>const char * const</code> locks both."),
      QUIZ("c4-const", "<code>char buf[] = \"abc\"; char * const p = buf;</code> Which statement is rejected by the compiler?", ["p[0] = 'x';", "*p = 'x';", "p = buf + 1;", "printf(\"%s\", p);"], 2, "p itself is constant, so you cannot make it point somewhere else. The characters it points to (in the writable array buf) can be changed freely."),
      H("Arrays and functions"),
      P("An array passed to a function decays into a pointer to its first element. Inside the function <code>sizeof</code> gives the pointer's size (8), not the array's, so always pass the length as a second parameter. The <code>char buf[20]</code> you give <code>fgets</code> or <code>scanf</code> is received as a <code>char *</code>."),
      QUIZ("c4-decay", "<code>void f(int a[]) { printf(\"%zu\", sizeof(a)); }</code> is called with an <code>int[10]</code>. What prints on a 64-bit machine?", ["40", "10", "8", "4"], 2, "The parameter a is really an int *, so sizeof(a) is the size of a pointer: 8. The length was lost at the call, which is why you pass it separately."),
      H("Reading a whole input"),
      P("<code>fgets(buf, BUFFLEN, stdin)</code> in a loop reads line by line, each line up to <code>BUFFLEN - 1</code> characters plus the null byte. See the types lesson for the full loop."),
      H("Converting text to integers: atoi and your own"),
      P("<code>atoi</code> from <code>&lt;stdlib.h&gt;</code> converts digits to an int: <code>atoi(\"\")</code> is 0, <code>atoi(\"0123\")</code> is 123, <code>atoi(\"-1234\")</code> is -1234. Writing your own shows how strings work: each digit character minus <code>'0'</code> is its value, and each step shifts the result one decimal place."),
      CODE(raw`
int atoi(const char s[]) {
    int res = 0;
    if (s[0] == '-') {
        for (int i = 1 ; s[i] != '\0' ; ++i ) {
            res = res * 10 + s[i] - '0';
        }
        return res * (-1);
    } else {
        for (int i = 0 ; s[i] != '\0' ; ++i ) {
            res = res * 10 + s[i] - '0';
        }
        return res;
    }
}
`),
      NOTE("<b>Correction:</b> naming your own function <code>atoi</code> while also including <code>&lt;stdlib.h&gt;</code> is a redefinition error, so call yours <code>my_atoi</code>. It also does no checking: non-digit characters give nonsense, and large values overflow. Real code uses <code>strtol</code>, which reports where it stopped."),
      P("Trace <code>\"-12\"</code>: the sign is detected, then <code>res</code> goes 0, then 1 (0*10+1), then 12 (1*10+2), and the sign is applied at the end: -12."),
    ],
  });

  // ------------------------------------------------------------------ c5
  add({
    id: "c5", slug: "preprocessor", title: "The preprocessor", ref: "Tutorial 3, Lecture 6",
    brief: [
      P("Before the compiler sees your code, the <b>preprocessor</b> rewrites it. It only looks at lines beginning with <code>#</code> and it works on text, not on meaning. <code>#include</code> pastes a file in. <code>#define</code> creates a constant or a macro, which is replaced wherever its name appears."),
      P("Because a macro is plain text replacement, the expansion can surprise you. The fix is to wrap each parameter and the whole body in brackets. Use <code>gcc -E</code> to see exactly what the preprocessor produced."),
      CODE(raw`
#define SQUARE(x) x * x
int result = SQUARE(3 + 2);
`),
      CODE(raw`int result = 3 + 2 * 3 + 2;     /* 11, not 25 */`, "out"),
      P("Missions are in <code>~/work/preprocessor/</code>."),
    ],
    missions: [
      {
        id: "square", title: "Fix the SQUARE macro",
        text: "<code>square.c</code> squares the sum of its two arguments, but <code>./square 3 2</code> prints 11. Fix the macro so it prints 25. Keep using the macro.",
        files: { "square.c": raw`#include <stdio.h>
#include <stdlib.h>

#define SQUARE(x) x * x

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int a = atoi(argv[1]);
    int b = atoi(argv[2]);
    int result = SQUARE(a + b);
    printf("Result: %d\n", result);
    return 0;
}
` },
        hint: "Put brackets around each use of <code>x</code> and around the whole body.",
        check: (sh, w) => cases(w, "square.c", [[{ args: ["3", "2"] }, "Result: 25\n"], [{ args: ["1", "1"] }, "Result: 4\n"], [{ args: ["0", "5"] }, "Result: 25\n"]]) &&
          has(w, "square.c", /#define\s+SQUARE\s*\(/) && has(w, "square.c", /SQUARE\s*\(\s*a\s*\+\s*b\s*\)/),
        solution: {
          files: { "square.c": raw`#include <stdio.h>
#include <stdlib.h>

#define SQUARE(x) ((x) * (x))

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int a = atoi(argv[1]);
    int b = atoi(argv[2]);
    int result = SQUARE(a + b);
    printf("Result: %d\n", result);
    return 0;
}
` }, cmds: ["gcc -Wall -o square square.c", "./square 3 2"]
        },
      },
      {
        id: "max", title: "Write MAX and MIN",
        text: "<code>maxmin.c</code> uses <code>MAX</code> and <code>MIN</code> but they are not defined. Define both as macros with parameters, using the ternary operator, so that <code>./maxmin 9 3</code> prints <code>max=9</code>, <code>min=3</code> and <code>twice=18</code>.",
        files: { "maxmin.c": raw`#include <stdio.h>
#include <stdlib.h>

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int x = atoi(argv[1]);
    int y = atoi(argv[2]);
    printf("max=%d\n", MAX(x, y));
    printf("min=%d\n", MIN(x, y));
    printf("twice=%d\n", 2 * MAX(x, y));
    return 0;
}
` },
        hint: "<code>#define MIN(a, b) ((a) &lt; (b) ? (a) : (b))</code>. The outer brackets matter for the <code>2 * MAX(...)</code> line.",
        check: (sh, w) => cases(w, "maxmin.c", [
          [{ args: ["9", "3"] }, "max=9\nmin=3\ntwice=18\n"], [{ args: ["3", "9"] }, "max=9\nmin=3\ntwice=18\n"], [{ args: ["-1", "-5"] }, "max=-1\nmin=-5\ntwice=-2\n"],
        ]) && has(w, "maxmin.c", /#define\s+MAX\s*\(/) && has(w, "maxmin.c", /#define\s+MIN\s*\(/) && has(w, "maxmin.c", /\?/),
        solution: {
          files: { "maxmin.c": raw`#include <stdio.h>
#include <stdlib.h>

#define MAX(a, b) ((a) > (b) ? (a) : (b))
#define MIN(a, b) ((a) < (b) ? (a) : (b))

int main(int argc, char *argv[]) {
    if (argc < 3) return 1;
    int x = atoi(argv[1]);
    int y = atoi(argv[2]);
    printf("max=%d\n", MAX(x, y));
    printf("min=%d\n", MIN(x, y));
    printf("twice=%d\n", 2 * MAX(x, y));
    return 0;
}
` }, cmds: ["gcc -Wall -o maxmin maxmin.c", "./maxmin 9 3"]
        },
      },
      {
        id: "debug", title: "Compile with -DDEBUG",
        text: "<code>debug.c</code> has a debug print inside <code>#ifdef DEBUG</code>. Build it twice: <code>quiet</code> with no flag and <code>loud</code> with <code>-DDEBUG</code>. Run both and compare the output.",
        files: { "debug.c": raw`#include <stdio.h>

int main(void) {
    int total = 0;
    for (int i = 1; i <= 3; i++) {
#ifdef DEBUG
        printf("DEBUG: i=%d total=%d\n", i, total);
#endif
        total += i;
    }
    printf("total=%d\n", total);
    return 0;
}
` },
        hint: "<code>gcc -DDEBUG -o loud debug.c</code>. The flag has the same effect as a <code>#define DEBUG</code> at the top of the file.",
        check: (sh, w) => w.ranHere(/^gcc\b.*-DDEBUG\b/, h => h.status === 0) &&
          w.ranHere(/^\.\/loud\b/, h => h.out.includes("DEBUG: i=1 total=0") && h.out.includes("total=6")) &&
          w.ranHere(/^\.\/quiet\b/, h => h.out === "total=6\n"),
        solution: { files: {}, cmds: ["gcc -o quiet debug.c", "gcc -DDEBUG -o loud debug.c", "./quiet", "./loud"] },
      },
      {
        id: "level", title: "Set a value with -D",
        text: "<code>level.c</code> picks its behaviour from a macro <code>LEVEL</code>, which defaults to 1. Build it as <code>verbose</code> with <code>-DLEVEL=3</code> and run it.",
        files: { "level.c": raw`#include <stdio.h>

#ifndef LEVEL
#define LEVEL 1
#endif

int main(void) {
#if LEVEL >= 3
    printf("verbose\n");
#elif LEVEL == 2
    printf("normal\n");
#else
    printf("quiet\n");
#endif
    printf("level=%d\n", LEVEL);
    return 0;
}
` },
        hint: "<code>gcc -DLEVEL=3 -o verbose level.c</code>, then <code>./verbose</code>.",
        check: (sh, w) => w.ranHere(/^gcc\b.*-DLEVEL=3\b/, h => h.status === 0) &&
          w.ranHere(/^\.\/verbose\b/, h => h.out === "verbose\nlevel=3\n"),
        solution: { files: {}, cmds: ["gcc -DLEVEL=3 -o verbose level.c", "./verbose"] },
      },
      {
        id: "expand", title: "See the expansion with -E",
        text: "Run the preprocessor only on <code>twice.c</code> and save the result as <code>twice.i</code> (use <code>gcc -E</code> and a redirect). Look in the file for what happened to <code>PI</code>.",
        files: { "twice.c": raw`#include <stdio.h>

#define PI 3.14
#define TWICE(x) ((x) + (x))

int main(void) {
    double c = 2 * PI;
    int n = TWICE(4);
    printf("%f %d\n", c, n);
    return 0;
}
` },
        hint: "<code>gcc -E twice.c &gt; twice.i</code>, then <code>cat twice.i</code> or <code>tail twice.i</code>.",
        check: (sh, w) => w.ranHere(/^gcc\b.*-E\b/) && w.exists("twice.i") && has(w, "twice.i", /\bmain\b/) &&
          has(w, "twice.i", /2\s*\*\s*3\.14/) && !has(w, "twice.i", /\bPI\b/),
        solution: { files: {}, cmds: ["gcc -E twice.c > twice.i", "tail -5 twice.i"] },
      },
    ],
    notes: [
      H("What the preprocessor does"),
      P("The preprocessor is part of the compilation pipeline. It goes through the file and only reads commands that start with <code>#</code>. It literally pastes the contents of included headers and the expansions of defines into the source before the compiler translates it. Pass <code>-E</code> to <code>gcc</code> to stop after this step and print the result:"),
      CODE(raw`
$ gcc -E twice.c
$ gcc -E twice.c > twice.i
`, "sh"),
      P("What gets included is text: extern declarations, typedefs, struct definitions, function prototypes. The linking half of the story is in the compiler pipeline lesson."),
      H("#define: constants and macros"),
      P("<code>#define</code> expresses constants and macros that are used in your source code. A constant macro is just a name for some text. A function-like macro looks like a function with parameters, but the preprocessor replaces the parameter symbols in the body with the argument <i>text</i>."),
      CODE(raw`
#define PI 3.14
#define SQUARE(x) ((x) * (x))
#define min(a, b) ((a) < (b) ? (a) : (b))
`),
      H("The classic bug"),
      CODE(raw`
#include <stdio.h>

#define SQUARE(x) x * x

int main() {
    int result = SQUARE(3 + 2);
    printf("Result: %d\n", result);
    return 0;
}
`),
      CODE(raw`Result: 11`, "out"),
      P("The macro expands to <code>3 + 2 * 3 + 2</code>. Multiplication binds tighter than addition, so that is 3 + 6 + 2 = 11. The correct macro is <code>#define SQUARE(x) ((x) * (x))</code>: brackets around every parameter, and around the whole expression so that something like <code>1 / SQUARE(2)</code> also works."),
      WARN("Macros evaluate their arguments each time the parameter appears. <code>SQUARE(i++)</code> expands to <code>((i++) * (i++))</code>, which increments <code>i</code> twice and is undefined behaviour. Pass macros plain values, or use a real function for anything with side effects. A function also gets type checking, which a macro does not."),
      H("The ternary operator"),
      P("Macros such as <code>min</code> use the ternary operator, which is an expression form of if/else:"),
      CODE(raw`(boolean expression) ? (value if true) : (value if false)`, "text"),
      CODE(raw`
int smaller = (a < b) ? a : b;
`),
      P("The macro <code>#define min(a, b) ((a) &lt; (b) ? (a):(b))</code> works for any numeric type. The cost is that the arguments are evaluated twice."),
      H("Conditional directives"),
      P("These let the same source be built in different ways:"),
      TABLE(["Directive", "Meaning"], [
        ["<code>#ifdef NAME</code>", "include the following lines only if NAME is defined"],
        ["<code>#ifndef NAME</code>", "include them only if NAME is not defined"],
        ["<code>#if expr</code>", "include them if the constant expression is true"],
        ["<code>#elif expr</code>", "else if"],
        ["<code>#else</code>", "else"],
        ["<code>#endif</code>", "ends the block"],
        ["<code>#undef NAME</code>", "forget a definition"],
      ]),
      CODE(raw`
#ifndef LEVEL
#define LEVEL 1
#endif

#if LEVEL >= 3
    printf("verbose\n");
#elif LEVEL == 2
    printf("normal\n");
#else
    printf("quiet\n");
#endif
`),
      P("You can define a name from the command line with <code>-D</code>: <code>gcc -DDEBUG prog.c</code> acts like <code>#define DEBUG</code> at the top, and <code>gcc -DLEVEL=3 prog.c</code> acts like <code>#define LEVEL 3</code>. The same <code>#ifndef</code> idea is used for header guards (see the header files lesson)."),
      H("Compiling with warnings and a standard"),
      CODE(raw`
$ clang -std=c11 -Wall file.c -o file
$ gcc -std=c11 -Wall file.c -o file
`, "sh"),
      P("<code>-Wall</code> enables all the common compiler warnings. Make it a habit."),
      NOTE("The notes write the standard as <code>-std=cll</code>. It is <code>c11</code>, the letter c and the digits one one."),
      H("Where these lines sit in the pipeline"),
      P("<code>gcc -c util.c</code> stops after the assembler and produces <code>util.o</code>. Several <code>.c</code> or <code>.o</code> files can then be combined with <code>gcc myprog.c util.o -o myprog</code>, and after changing one <code>.c</code> file you only recompile that file and relink. The compiler pipeline lesson covers this in full."),
      QUIZ("c5-macro", "With <code>#define DOUBLE(x) x + x</code>, what does <code>3 * DOUBLE(2)</code> evaluate to?", ["12", "8", "10", "6"], 1, "It expands to 3 * 2 + 2, which is 6 + 2 = 8. With ((x) + (x)) it would be 3 * 4 = 12."),
      QUIZ("c5-ifdef", "Which gcc flag makes <code>#ifdef DEBUG</code> true without editing the source?", ["-E", "-DDEBUG", "-Wall", "-std=debug"], 1, "-D defines a macro on the command line. -E only runs the preprocessor, -Wall turns on warnings."),
    ],
  });
})(typeof window !== "undefined" ? window : globalThis);
