(function (g) {
  "use strict";

  const P = html => ({ t: "p", html });
  const H = text => ({ t: "h", text });
  const CODE = (code, lang) => ({ t: "code", code: code.replace(/^\n/, "").replace(/\s+$/, ""), lang: lang || "c" });
  const NOTE = html => ({ t: "note", html });
  const WARN = html => ({ t: "warn", html });
  const LIST = items => ({ t: "list", items });
  const HTML = html => ({ t: "html", html });
  const TASKS = items => ({ t: "tasks", items });
  const QUIZ = (id, q, options, answer, why, code) => ({ t: "quiz", id, q, options, answer, why, code });
  const STEP = (id, make, caption) => ({ t: "stepper", id, make, caption });

  const ran = (sh, re, test) => sh.history.some(h => re.test(h.cmd) && (!test || test(h)));
  const outHas = (sh, re, text) => sh.history.some(h => re.test(h.cmd) && h.out.includes(text));
  const exists = (sh, p) => !!sh.get(p);

  const LESSONS = {};
  const add = (id, title, ref, blocks) => { LESSONS[id] = { id, title, ref, blocks }; };

  add("u1", "The Unix idea", "Tutorial 1", [
    P("Linux is a family of operating systems built around one design idea: write small programs that each do one job well, and let them work together. Three rules capture it."),
    LIST([
      "Write programs that do one thing and do it well.",
      "Write programs that work together.",
      "Write programs that handle text streams, because text is the universal interface.",
    ]),
    P("Everything in Unix is either a <b>file</b> or a <b>process</b>. A file is any collection of data, and even a device can be treated as a file. A process is a program that is currently being executed."),
    P("The <b>kernel</b> is the master control program: it starts and stops programs and handles other low-level jobs. The <b>shell</b> is a text interface for talking to it. <code>bash</code> (the Bourne Again SHell) is the one you will use, and it is a Turing-complete language in its own right."),
    P("The prompt reads <code>user:~$</code>. The <code>~</code> is short for your home directory, and the <code>$</code> means you are not the root user."),
    H("Keyboard shortcuts"),
    LIST([
      "<kbd>Ctrl</kbd>+<kbd>C</kbd> terminates the running program.",
      "<kbd>Ctrl</kbd>+<kbd>D</kbd> sends end-of-file (EOF) to the running program.",
      "<kbd>Ctrl</kbd>+<kbd>A</kbd> jumps to the start of the line, <kbd>Ctrl</kbd>+<kbd>E</kbd> to the end.",
    ]),
    NOTE("The shell splits what you type on whitespace. The first word is the command, the rest are its arguments. <code>echo Hello</code> is the command <code>echo</code> with the argument <code>Hello</code>."),
    P("The terminal docked at the bottom of this page is a simulation of that shell, with a small filesystem to explore. Try the shortcuts in it, then:"),
    TASKS([
      { id: "echo", text: "Print Hello with <code>echo</code>", check: sh => outHas(sh, /^echo\b/, "Hello") },
      { id: "date", text: "Ask the machine for the date with <code>date</code>", check: sh => ran(sh, /^date\b/) },
    ]),
  ]);

  add("u2", "Paths and navigating", "Tutorial 1, Lecture 1", [
    P("When you type a command, the shell looks for a program of that name in each directory listed in the special variable <code>$PATH</code>. <code>which</code> tells you where it found it."),
    CODE(`
$ echo $PATH
/usr/local/bin:/usr/bin:/bin
$ which echo
/usr/bin/echo
`, "sh"),
    H("The filesystem"),
    P("On Linux and macOS the path <code>/</code> is the root of the entire filesystem. (On Windows, <code>/</code> is only the root of each disk, such as C:.) Some top-level directories worth knowing:"),
    LIST([
      "<code>home</code>: each user's own files (documents, downloads, desktop).",
      "<code>bin</code>: binary executables that run most processes on the system.",
      "<code>boot</code>: a separate boot partition, not just a directory (<code>lsblk</code> shows it).",
      "<code>lib</code>: shared libraries and kernel modules.",
      "<code>dev</code>: devices, as files. Everything connected to the machine can be treated as a file.",
    ]),
    H("Moving around"),
    P("<code>.</code> is the current directory and <code>..</code> is its parent. An <b>absolute</b> path starts with <code>/</code>. A <b>relative</b> path is measured from where you are, such as <code>./notes</code>, <code>../c</code> or just <code>notes</code>."),
    CODE(`
$ pwd            print the working directory
$ ls             list files
$ ls -l          long format: permissions, owner, size, date
$ ls -a          include hidden files (names starting with .)
$ cd new         change directory
$ man ls         the manual page for ls
$ ls --help      a quick usage summary
`, "sh"),
    NOTE("Many commands take <b>flags</b> that start with <code>-</code> and change what they do. <code>ls -l</code> is especially useful because it shows permissions, size and the user who made the file."),
    TASKS([
      { id: "path", text: "Print your <code>$PATH</code>", check: sh => outHas(sh, /^echo\s+\$PATH/, "/usr/bin") },
      { id: "which", text: "Find where <code>echo</code> lives with <code>which</code>", check: sh => ran(sh, /^which\s+echo/) },
      { id: "cd", text: "<code>cd</code> into <code>documents</code>, then print where you are with <code>pwd</code>", check: sh => ran(sh, /^pwd/, h => h.out.trim() === "/home/user/documents") },
      { id: "hidden", text: "List your home folder including hidden files (<code>ls -a</code> in <code>~</code>)", check: sh => ran(sh, /^ls\s+-\w*a/, h => h.out.includes(".bashrc")) },
      { id: "dev", text: "Look at the devices: <code>ls /dev</code>", check: sh => ran(sh, /^ls\s+(-\w+\s+)?\/dev/) },
      { id: "cpu", text: "Even the CPU is a file: <code>cat /proc/cpuinfo</code>", check: sh => ran(sh, /^cat\s+\/proc\/cpuinfo/) },
    ]),
  ]);

  add("u3", "Working with files", "Tutorial 1", [
    P("Five commands cover most day-to-day file work."),
    CODE(`
$ mkdir new                  make a folder
$ touch newfile.txt          make an empty file
$ cp /usr/share/dict/words ~/            copy a file to your home folder
$ cp <file1> <file2> ... <destination>   copy several files into a folder
$ cp -r <folder> <destination>           copy a folder and its contents
$ mv DS1234.jpg photo.jpg                rename
$ mv photo.jpg ~/pictures                move into a folder
$ rm -rf ~/pictures                      delete a folder and everything in it
`, "sh"),
    WARN("<code>rm -rf</code> has no undo and no confirmation. (In this simulator it will refuse to delete your home folder, which a real shell would not.)"),
    H("Wildcards"),
    P("The <code>*</code> stands for any run of characters, so you can talk about a whole category of files at once."),
    CODE(`
$ cat a.txt b.txt c.txt
$ cat *.txt
$ cat *
`, "sh"),
    NOTE("<code>cat</code> is short for concatenate: it joins files and prints the result."),
    H("Permissions"),
    P("<code>ls -l</code> shows permissions as <code>rwx</code> triples for the owner, the group and everyone else. <code>chmod</code> changes them, for example <code>chmod u+x myscript.sh</code> lets the owner execute a file. The <b>root</b> user can do anything, which is why you normally are not root. <code>sudo</code> lets you act as the &ldquo;super doer&rdquo; when you must."),
    TASKS([
      { id: "mkdir", text: "Make a folder called <code>new</code> in your home folder", check: sh => { const n = sh.get("/home/user/new"); return !!n && n.t === "d"; } },
      { id: "touch", text: "Create an empty <code>newfile.txt</code> inside it", check: sh => exists(sh, "/home/user/new/newfile.txt") },
      { id: "cp", text: "Copy <code>/usr/share/dict/words</code> into your home folder", check: sh => exists(sh, "/home/user/words") || exists(sh, "/home/user/dict.txt") },
      { id: "mv", text: "Rename that copy to <code>dict.txt</code> with <code>mv</code>", check: sh => exists(sh, "/home/user/dict.txt") && !exists(sh, "/home/user/words") },
      { id: "cat", text: "Print every <code>.txt</code> file in <code>documents</code> with one <code>cat</code> and a wildcard", check: sh => outHas(sh, /^cat\b.*\*/, "apple") },
    ]),
  ]);

  add("u4", "Streams, redirection and pipes", "Tutorial 1, Lecture 1", [
    P("By default a program has two streams: input and output. The shell can rewire them into or out of files. <code>&gt;</code> and <code>&lt;</code> are the redirectors."),
    CODE(`
$ echo hello > hello.txt            output goes into a file
$ cat hello.txt
hello
$ cat < hello.txt                   input comes from a file
hello
$ cat < hello.txt > hello2.txt      both at once
`, "sh"),
    P("<code>&gt;&gt;</code> appends instead of overwriting. <code>printf</code> prints formatted text:"),
    CODE(`
$ printf "Hello, %s\\n" Alice
Hello, Alice
$ printf "%-3s %-15s %-5s\\n" ID Name Score
ID  Name            Score
`, "sh"),
    H("grep and pipes"),
    P("<code>grep</code> finds lines that match a pattern. In a pattern, <code>^</code> means &ldquo;at the start of the line&rdquo;. The pipe <code>|</code> connects one program's output to the next program's input, which is rule two of the Unix philosophy in action."),
    CODE(`
$ grep "^a" /usr/share/dict/words              every word starting with a
$ grep "^a" /usr/share/dict/words | wc -l      how many of them
`, "sh"),
    H("Testing with redirection"),
    P("Redirection makes it easy to test a program against saved input and expected output. <code>myscript.sh</code> asks for a number and echoes it; <code>test1.in</code> holds the input and <code>test1.expected</code> the output we want."),
    CODE(`
$ ./myscript.sh < test1.in | diff - test1.expected
$ echo $?
0
`, "sh"),
    NOTE("<code>diff</code> prints nothing when the files match. <code>$?</code> holds the exit status of the last command, and 0 means success. Using a pipe instead of an intermediate file does the whole check in one step."),
    TASKS([
      { id: "redir", text: "Write <code>hello</code> into a file with <code>&gt;</code>", check: sh => ran(sh, /echo\s+hello\s*>\s*\S+/) },
      { id: "grep", text: "Count the words starting with a: <code>grep \"^a\" /usr/share/dict/words | wc -l</code>", check: sh => ran(sh, /grep.*\^a.*words\s*\|\s*wc\s+-l/, h => h.status === 0) },
      { id: "diff", text: "Run the pipe test. You will first need <code>cd ~/scripts</code> and <code>chmod u+x myscript.sh</code>", check: sh => ran(sh, /myscript\.sh\s*<\s*test1\.in\s*\|\s*diff\s+-\s+test1\.expected/, h => h.status === 0 && h.out === "") },
      { id: "status", text: "Check the exit status with <code>echo $?</code>", check: sh => ran(sh, /^echo\s+\$\?/, h => h.out.trim() === "0") },
    ]),
  ]);

  add("u5", "Shell scripts", "Tutorial 1", [
    P("bash is a programming language. Anything you can type, you can save in a file and run."),
    H("Variables"),
    CODE(`
foo="bar"        no spaces around the =
echo foo         prints: foo
echo $foo        prints: bar
foo=$(ls)        $( ) or backticks capture another command's output
bar=\`ls\`
`, "sh"),
    H("Conditionals"),
    P("An <code>if</code> block ends with <code>fi</code> (if backwards)."),
    CODE(`
if [ "$foo" = "$bar" ];
then
    echo sesquipedalian
else
    echo loquacious
fi
`, "sh"),
    H("Loops"),
    CODE(`
for file_var in $(ls); do
    echo file: $file_var
done

for i in $(seq 1 10); do
    echo $i
done

foo=0
while [ $foo -lt 10 ]; do
    echo $foo
    let foo=foo+2
done
`, "sh"),
    H("A script"),
    P("This script counts the regular files in a folder. <code>$1</code> is its first argument, <code>find -maxdepth 1 -type f</code> lists only files directly inside that folder, and <code>wc -l</code> counts the lines."),
    CODE(`
#!/bin/bash
dir_name=$(basename "$1")
file_count=$(find "$1" -maxdepth 1 -type f | wc -l)
echo "$dir_name has $file_count files"
`, "sh"),
    NOTE("The first line says which program should interpret the file. To run a script directly it must be executable: <code>chmod u+x count_files.sh</code> and then <code>./count_files.sh</code>. A one-line alternative for counting files is <code>ls -l | grep \"^-\" | wc -l</code>, because regular files start with a dash in the long listing."),
    TASKS([
      { id: "script", text: "In <code>~/scripts</code>, make <code>count_files.sh</code> executable and run it on <code>~/documents</code>", check: sh => outHas(sh, /count_files\.sh/, "documents has 4 files") },
      { id: "loop", text: "Run a <code>for</code> loop on one line, such as <code>for f in *; do echo file: $f; done</code>", check: sh => ran(sh, /\bfor\b.*\bdo\b.*\bdone\b/, h => h.status === 0) },
      { id: "if", text: "Run an <code>if ... then ... fi</code> on one line", check: sh => ran(sh, /\bif\b.*\bthen\b.*\bfi\b/, h => h.status === 0) },
    ]),
  ]);

  add("u6", "Compiling and make", "Tutorial 2, Tutorial 3, Assignment 1", [
    P("Programs are turned into runnable form by other programs, in four phases:"),
    LIST([
      "<b>Preprocessing</b>: the preprocessor rewrites the C file according to the directives that start with <code>#</code>. <code>#include &lt;stdio.h&gt;</code> pastes that header's text in.",
      "<b>Compilation</b>: the compiler translates the text into an assembly-language program.",
      "<b>Assembly</b>: the assembler turns that into machine instructions, packaged as a relocatable object file (<code>.o</code>).",
      "<b>Linking</b>: the linker merges the <code>.o</code> files into one executable.",
    ]),
    CODE(`
$ gcc -o hello_world hello_world.c       compile and link
$ ./hello_world
$ gcc -c util.c                          only make util.o
$ gcc myprog.c util.o -o myprog          link them together
$ clang -std=c11 -Wall file.c -o file    -Wall turns on all warnings
`, "sh"),
    WARN("Typing out compile commands for every file does not scale, and recompiling everything for a one-line change wastes time. Build tools such as <b>make</b> (also Maven, rake and ant) do it for you."),
    H("Makefiles"),
    P("A make rule has a <b>target</b> (the file you want), its <b>dependencies</b> (the files it is built from) and an <b>action</b> (a shell command that makes it). The action line must start with a single tab, not spaces: makefiles are whitespace-sensitive."),
    CODE(`
CC=gcc

all: hello square sizes

hello: hello.c
	$(CC) -o hello hello.c

clean:
	rm -f hello square sizes
`, "sh"),
    LIST([
      "<code>make hello</code> builds just that target. <code>make all</code> builds everything it lists.",
      "<code>CC=gcc</code> is a variable, substituted wherever <code>$(CC)</code> appears.",
      "<code>clean</code> has no dependencies, so it is a rule you ask for by name to tidy up.",
      "make only rebuilds a target when one of its dependencies is newer.",
    ]),
    P("There is a Makefile in <code>~/c</code> with that content."),
    TASKS([
      { id: "make", text: "In <code>~/c</code>, run <code>make</code> and watch it build everything", check: sh => outHas(sh, /^make$/, "gcc -o hello hello.c") },
      { id: "again", text: "Run <code>make</code> again: it knows nothing changed", check: sh => ran(sh, /^make$/, h => /Nothing to be done/.test(h.out)) },
      { id: "touch", text: "<code>touch hello.c</code> then <code>make hello</code>: only that target rebuilds", check: sh => sh.history.some((h, i) => /^touch\s+hello\.c/.test(h.cmd) && sh.history.slice(i + 1).some(k => /^make\s+hello/.test(k.cmd) && k.out.includes("gcc -o hello"))) },
      { id: "run", text: "Run the program you built: <code>./hello</code>", check: sh => outHas(sh, /^\.\/hello/, "Hello, World!") },
      { id: "clean", text: "Tidy up with <code>make clean</code>", check: sh => ran(sh, /^make\s+clean/, h => h.status === 0) },
    ]),
    H("A macro trap"),
    P("<code>square.c</code> in the same folder defines <code>#define SQUARE(x) x * x</code> and prints <code>SQUARE(3 + 2)</code>. The preprocessor does plain text substitution before the compiler sees anything."),
    QUIZ("square", "What does it print?", ["25", "11", "10", "It does not compile"], 1, "The preprocessor pastes the text, giving 3 + 2 * 3 + 2. Multiplication happens first: 3 + 6 + 2 = 11. Writing the macro as ((x) * (x)) with brackets fixes it.", "int result = SQUARE(3 + 2);\nprintf(\"Result: %d\\n\", result);"),
  ]);

  add("m1", "Program memory", "Lecture 1, Lecture 4", [
    P("There is <b>physical</b> memory (the actual RAM) and <b>virtual</b> memory, which is an abstraction. From a program's point of view it owns a huge range of virtual addresses, always bigger than the real RAM, and the OS maps pieces onto physical memory as needed. When C prints an address with <code>%p</code>, it is a virtual address, not a physical one."),
    P("Virtual memory is laid out in the same way for most programs, in four areas:"),
    LIST([
      "<b>Code</b>: the program's instructions.",
      "<b>Static / global</b>: global variables and <code>static</code> variables. Space is reserved when the program is built.",
      "<b>Heap</b>: memory you ask for while running (<code>malloc</code>). It grows and shrinks.",
      "<b>Stack</b>: local variables, function arguments, return addresses. It grows and shrinks as functions are called and return.",
    ]),
    P("Which area does each of these live in? Pick a region for each one and the map on the right lights up."),
    { t: "regions", id: "regions", cfg: {
      code: `int a;
int main() {
    int b;
    int *p;
    p = malloc(40);
}
int doit(int c) {
    static int d;
}`,
      items: [
        { q: "a", a: "static", why: "Globals are fixed at compile time and live in static/global memory.", hint: "It is declared outside every function." },
        { q: "b", a: "stack", why: "Local variables live in the function's stack frame.", hint: "It is a local variable of main." },
        { q: "p", a: "stack", why: "The pointer variable p is a local, so it is on the stack. What it points at is another matter.", hint: "p itself is a local variable. Think about the pointer, not what it points to." },
        { q: "*p", a: "heap", why: "malloc gives memory from the heap, so the 40 bytes p points at are on the heap.", hint: "These bytes came from malloc." },
        { q: "c", a: "stack", why: "Function parameters live on the stack, in the callee's frame.", hint: "It is a parameter." },
        { q: "d", a: "static", why: "A static local keeps its value between calls, so it lives with the globals, not on the stack.", hint: "It is declared static." },
      ] } },
    NOTE("Space for the stack and heap changes at run time. Static, global and code are fixed when the program is built."),
    H("Try it"),
    P("<code>sizes.c</code> in <code>~/c</code> prints the size of the basic types. <code>sizeof</code> always answers in bytes."),
    TASKS([
      { id: "sizes", text: "Compile and run it: <code>cd ~/c</code>, <code>gcc -o sizes sizes.c</code>, <code>./sizes</code>", check: sh => outHas(sh, /^\.\/sizes/, "int datatype is 4") },
    ]),
    QUIZ("ptrsize8", "On a 64-bit machine, how many bytes is a pointer to anything?", ["4", "8", "16", "It depends on what it points to"], 1, "An address is 64 bits on a 64-bit machine, so 8 bytes. (On a 32-bit machine pointers are 4 bytes, which is why 32-bit systems top out near 4 GB of addressable memory.)"),
  ]);

  add("m2", "Pointers", "Lecture 2, Tutorial 2", [
    P("A pointer is a variable whose value is an address. That is all it is. Step through the example and watch the two variables."),
    STEP("pointers", () => TRACES.pointers()),
    NOTE("<code>&amp;</code> (address-of) and <code>*</code> (dereference) are overloaded: <code>&amp;</code> is also bitwise AND and <code>*</code> is also multiplication. The compiler tells them apart from what they are applied to."),
    H("Why pointers matter: swap"),
    P("C passes arguments by value, copying them into the callee's frame. To let a function change the caller's variables, pass their addresses. Flip between the two versions:"),
    STEP("swap", () => TRACES.swap()),
    H("Pointers to pointers"),
    CODE(`
int num = 5;
int* pointer_to_num = &num;
int** pointer_to_pointer = &pointer_to_num;

*pointer_to_num          is 5
**pointer_to_pointer     is also 5
`),
    P("Reading <code>int **tricky</code>: a pointer to a pointer to an int. Depending on how it is used it can mean a pointer to one pointer, an array of addresses that each point to an int, or an array of addresses that each point to an array of ints."),
    H("sizeof, pointers and arrays"),
    P("Predictions go wrong here, so try one. With these declarations:"),
    QUIZ("ptrsize", "What does the first printf print?", ["6 6", "8 6", "8 8", "6 8"], 1, "sizeof(ptr) is the size of a pointer, 8 bytes. sizeof(array) is the size of the whole array: five letters plus the terminating \\0, 6 bytes. The second line prints 1 8: sizeof(*ptr) is a char, and sizeof(&array) is the size of a pointer.", `const char * ptr = "hello";
const char array[] = "hello";
printf("%zu %zu\\n", sizeof(ptr), sizeof(array));`),
    TASKS([
      { id: "run", text: "Check against a real compile: <code>cd ~/c</code>, <code>gcc -o ptrsize ptrsize.c</code>, <code>./ptrsize</code>", check: sh => outHas(sh, /^\.\/ptrsize/, "8 6") },
    ]),
  ]);

  add("m3", "Arrays, strings and pointer arithmetic", "Lecture 2", [
    P("An array is a run of consecutive elements in virtual memory. A string in C is just an array of <code>char</code> ending in a null byte, <code>\\0</code>. That is the value 0, not the character <code>'0'</code>. So <code>char s[] = \"rowing\"</code> needs 7 bytes."),
    P("Because pointers hold addresses, you can walk an array by moving a pointer. Step through it:"),
    STEP("stringWalk", () => TRACES.stringWalk()),
    H("Pointer arithmetic"),
    P("Adding to a pointer moves it by whole elements, not by bytes:"),
    CODE(`
address of *(p + n)  =  address of p  +  sizeof(type) * n
`, "out"),
    P("So <code>ptr++</code> on a <code>char*</code> adds 1, while on an <code>int*</code> it adds 4. And since 0 is false in C, the loop can be shortened to <code>while (*ptr)</code>."),
    QUIZ("arith", "<code>int x[4]; int *p = x;</code> How many bytes past p is the address <code>p + 2</code>?", ["2", "4", "8", "16"], 2, "Each int is 4 bytes, so p + 2 is 2 * 4 = 8 bytes further on."),
    QUIZ("nullsize", "<code>char s[] = \"he\";</code> What is <code>sizeof(s)</code>?", ["2", "3", "4", "8"], 1, "h, e and the terminating \\0 make 3 bytes. Arrays do not store the null byte unless the string literal supplies it."),
    H("Two gotchas"),
    WARN("<b>Arrays forget their length.</b> C only knows a variable is an array where it was declared. Pass it to a function and it decays into a pointer to the first element, with no length attached. Always pass the length too. This is a huge source of bugs."),
    WARN("<b>Pointer to a literal vs your own array.</b> <code>char *msg = \"rowing\"</code> points at the program's string literal, which you must not modify. <code>char hobby[] = \"rowing\"</code> makes your own writable copy, so <code>hobby[3] = 'Z'</code> is fine. Also, you can do <code>msg = hobby + 1</code> but not <code>hobby += 1</code>: an array name is not a variable you can reassign."),
    H("const and pointers"),
    CODE(`
const char *fileheader = "P1";
fileheader[1] = '3';          illegal: the value is fixed

char * const fileheader = "P1";
fileheader = "P3";            illegal: the address is fixed
`),
    P("Read it by what is next to <code>const</code>: either the characters are protected, or the pointer itself is."),
  ]);

  add("m4", "Structs, unions and padding", "Lecture 3, Tutorial 4", [
    P("A <b>struct</b> groups values of different types into one block, whose size is fixed when the program is compiled."),
    CODE(`
struct coordinate {
    int x;
    int y;
};

struct coordinate point;                          // method 1
point.x = 0;
point.y = 0;

struct coordinate point = { 0, 0 };               // method 2
struct coordinate point = { .x = 0, .y = 0 };     // method 3

struct coordinate* point_ptr = &point;
(*point_ptr).x;                                   // access through a pointer
point_ptr->x;                                     // the same, with the arrow operator
`),
    P("An <b>enum</b> is a list of names for integers: <code>enum colour { red, purple, pink, green, blue = 512, black = -20 };</code>. Printing one gives the number, not the name."),
    H("Structs and pointers to themselves"),
    P("A struct needs a known size, so it cannot contain a variable-length array or an undeclared struct, and cannot contain itself. A pointer has a fixed size, so a struct can contain a pointer to itself. That is how linked lists work."),
    CODE(`
struct bad_node {
    int value;
    struct bad_node next;       // invalid: no way to size this
};
struct good_node {
    int value;
    struct good_node* next;     // valid: a pointer is always 8 bytes
};
`),
    H("Structs are passed by copy"),
    STEP("passByCopy", () => TRACES.passByCopy()),
    H("Padding and unions"),
    P("The compiler lines every member up at an address that is a multiple of its own size, and pads the end so the whole struct is a multiple of its largest member. A <b>union</b> stores its members on top of each other, so its size is that of the largest. Look at each one, with and without reordering:"),
    { t: "padding", id: "padding", cfg: { structs: [
      { name: "struct Example", decl: "struct Example {\n    char a;\n    int b;\n    char c;\n};", fields: [{ n: "char a", size: 1, align: 1 }, { n: "int b", size: 4, align: 4 }, { n: "char c", size: 1, align: 1 }] },
      { name: "struct Example1", decl: "struct Example1 {\n    char a;\n    char b;\n    char c;\n};", fields: [{ n: "char a", size: 1, align: 1 }, { n: "char b", size: 1, align: 1 }, { n: "char c", size: 1, align: 1 }] },
      { name: "struct Example2", decl: "struct Example2 {\n    char a;\n    char b;\n    int c;\n};", fields: [{ n: "char a", size: 1, align: 1 }, { n: "char b", size: 1, align: 1 }, { n: "int c", size: 4, align: 4 }] },
      { name: "struct Example3", decl: "struct Example3 {\n    int a;\n    double b;\n};", fields: [{ n: "int a", size: 4, align: 4 }, { n: "double b", size: 8, align: 8 }] },
      { name: "struct quoll", decl: "struct quoll {\n    char name[20];\n    uint8_t age;\n};", fields: [{ n: "char name[20]", size: 20, align: 1 }, { n: "uint8_t age", size: 1, align: 1 }] },
      { name: "struct quokka", decl: "struct quokka {\n    char* name;\n    struct quokka* quokka_father;\n    struct quokka* quokka_mother;\n};", fields: [{ n: "char* name", size: 8, align: 8 }, { n: "quokka* father", size: 8, align: 8 }, { n: "quokka* mother", size: 8, align: 8 }] },
      { name: "union number", union: true, decl: "union number {\n    int i;\n    float f;\n    double d;\n};", fields: [{ n: "int i", size: 4, align: 4 }, { n: "float f", size: 4, align: 4 }, { n: "double d", size: 8, align: 8 }] },
      { name: "union mammal", union: true, decl: "union mammal {\n    struct quoll l;\n    struct quokka a;\n};", fields: [{ n: "struct quoll", size: 21, align: 1 }, { n: "struct quokka", size: 24, align: 8 }] },
    ] } },
    QUIZ("example2", "What is <code>sizeof(struct Example2)</code>: a char, a char, then an int?", ["6", "8", "12", "4"], 1, "The two chars take bytes 0 and 1. The int must start on a multiple of 4, so two bytes of padding follow, then the int fills bytes 4 to 7. The total is 8."),
    NOTE("Only one member of a union holds a meaningful value at a time: writing <code>n.f</code> overwrites what was in <code>n.i</code>."),
  ]);

  add("m5", "The call stack", "Lecture 4, Tutorial 5", [
    P("When you call a function, the system sets aside a <b>stack frame</b> for it. A frame holds three things: the parameters, the local variables and the return address. Several frames can be open at once (main calls move, which calls direction), but only the top one is active. A frame is popped when its function returns."),
    P("Calling a function means: push the arguments, push the return address, jump to the function's code, make room for its locals, run, then pop everything and jump back."),
    STEP("factorial", () => TRACES.factorial()),
    H("Returning the address of a local"),
    P("A local variable lives only as long as its frame. So returning a pointer to one hands the caller an address into memory that is about to be reused:"),
    STEP("dangling", () => TRACES.dangling()),
    QUIZ("dangle", "Why is <code>return &date;</code> in that function a bug?", ["Structs cannot be returned", "date's frame is popped on return, so the address is no longer valid", "The & operator only works on ints", "It leaks memory"], 1, "date lives in function's stack frame. When the function returns, the frame is popped and that memory can be overwritten. The fix is to return the struct by value, or to malloc it so it lives on the heap."),
    H("Inspecting the stack with gdb"),
    P("GDB, the GNU Debugger, lets you stop a program and look at its stack. (GNU stands for &ldquo;GNU's Not Unix&rdquo;.) Compile with <code>-g</code> so the program carries debug information."),
    HTML(`<table class="gdb"><tr><th>command</th><th>what it does</th></tr>
<tr><td><code>gcc stack.c -o program -g</code></td><td>compile with debug info</td></tr>
<tr><td><code>gdb ./program</code></td><td>start the debugger</td></tr>
<tr><td><code>list</code></td><td>show the source</td></tr>
<tr><td><code>b 8</code></td><td>set a breakpoint on line 8</td></tr>
<tr><td><code>r</code></td><td>run until the breakpoint</td></tr>
<tr><td><code>info locals</code></td><td>show the local variables</td></tr>
<tr><td><code>next</code></td><td>run one line</td></tr>
<tr><td><code>bt</code> / <code>backtrace</code></td><td>show the stack of calls</td></tr>
<tr><td><code>finish</code></td><td>run until the current function returns</td></tr>
<tr><td><code>p &amp;ret</code></td><td>print the address of a variable</td></tr></table>`),
  ]);

  add("m6", "The heap", "Lecture 4, Tutorial 5", [
    P("The heap is memory you request while the program runs. It is much larger than the stack, and unlike the stack it is not tied to function calls: a block stays until you free it. The price is that C has no garbage collection, so you manage it yourself. Missing a <code>free</code> is a <b>memory leak</b>."),
    CODE(`
#include <stdlib.h>
void *malloc(size_t size);               // size bytes, or NULL on failure
void *calloc(size_t num, size_t size);   // num blocks, cleared to 0
void *realloc(void *ptr, size_t size);   // resize; may move the block
void free(void *ptr);                    // give it back
`),
    P("They return a <code>void*</code>, a pointer with no type, which you cast to the type you want. Step through three versions of the same program:"),
    STEP("heap", () => TRACES.heap()),
    WARN("<b>Count in bytes.</b> <code>malloc(10)</code> gives 10 bytes, which is not room for 10 ints. You need <code>sizeof(int) * 10</code>, which is 40. Use <code>sizeof</code> wherever you can."),
    H("Safety rules"),
    LIST([
      "Free memory you no longer need.",
      "Never free memory that was not allocated, and never free the same block twice.",
      "Never use memory after freeing it.",
      "Know how much you need, and remember a C string needs a byte for the <code>\\0</code>.",
      "Check that the allocation succeeded.",
    ]),
    H("A linked list"),
    P("Structs, dynamic allocation and pointers together give you a linked list. Each node is a heap block holding a value and a pointer to the next node."),
    STEP("linkedList", () => TRACES.linkedList()),
    QUIZ("leak", "A function mallocs a block, stores the pointer in a local variable, and returns without calling free. What happens to the block?", ["It is freed automatically when the function returns", "It stays allocated with no way to reach it: a leak", "The program crashes", "It moves to the stack"], 1, "Only the pointer variable (on the stack) is popped. The block is on the heap and stays allocated until the program ends, but nothing points to it any more."),
  ]);

  add("p1", "What is a process?", "Lecture 7", [
    P("A process is a program being run, together with the memory image the OS builds for it. The OS manages all the memory, devices and communication, and needs memory of its own too. Every process gets a <b>PID</b>, handed out in the order the OS schedules them. A shell is a process too, and every command you run from it becomes a new one."),
    HTML(`<div class="split">
<div class="split-col"><div class="split-title">User space</div>
<div class="blk blk-stack">Stack <small>grows down</small></div>
<div class="blk blk-lib">Shared libraries</div>
<div class="blk blk-heap">Heap <small>grows up</small></div>
<div class="blk blk-static">Static / global</div>
<div class="blk blk-code">Code</div></div>
<div class="split-col"><div class="split-title">Kernel space</div>
<div class="blk blk-kernel">OS functions and data</div>
<div class="blk blk-kernel">I/O and devices</div>
<div class="blk blk-kernel">Process tables</div></div></div>`),
    LIST([
      "<b>User space</b>: your processes. They are treated as untrusted: they can run and die, and they are independent of each other.",
      "<b>Kernel space</b>: only processes with the right privileges can read, write or execute here. All the connected devices live here, so the hardware is protected.",
      "A user process reaches the kernel through a <b>system call</b>. The system checks the request and the privilege level, and then grants access.",
    ]),
    P("A process's memory is a range of <b>virtual</b> addresses, mapped to physical memory (RAM, cache, disk) only when needed. Several processes share the same finite memory, and whatever does not fit in RAM spills to secondary storage. There is no single strict layout: it depends on the OS."),
    H("main and the environment"),
    CODE(`
int main(int argc, char * argv[], char * envp[])
`),
    P("<code>argv</code> holds the command-line arguments, with <code>argv[0]</code> the program's own name. <code>envp</code> is an array of strings, one per environment variable. You can print them all to see what your terminal carries."),
    TASKS([
      { id: "env", text: "See the environment variables a process is given: <code>env</code>", check: sh => ran(sh, /^(env|printenv)$/) },
    ]),
    QUIZ("syscall", "How does a user program read from a device such as a disk?", ["It reads the device's memory directly", "It makes a system call, and the kernel checks privileges", "It asks the shell", "It cannot"], 1, "Devices live in kernel space. User code asks through a system call, and the kernel checks privilege before granting access."),
    QUIZ("samevaddr", "Two different processes both show a variable at virtual address 0x7ffd3c80. Do they share that variable?", ["Yes, it is the same memory", "No, each process has its own virtual address space", "Only if one is the parent of the other", "Only on a 32-bit machine"], 1, "Virtual addresses are per process. The same address in two processes usually maps to different physical memory. You will see this with fork next."),
  ]);

  add("p2", "fork: copying a process", "Lecture 7, Tutorial 8", [
    P("<code>fork()</code> creates a child process that is a copy of the parent's memory image. Both then run in parallel. They start with the same stack, heap and program counter, so both carry on from just after the call. The only difference is what <code>fork</code> returns:"),
    LIST([
      "<b>0</b> in the child.",
      "The child's <b>PID</b> in the parent.",
      "<b>-1</b> in the parent if the fork failed.",
    ]),
    P("Run this program both ways. Which process the scheduler lets go first is not something you control, so the output order can differ."),
    STEP("fork", () => TRACES.fork()),
    QUIZ("forkret", "What does <code>fork()</code> return in the child?", ["The parent's PID", "The child's own PID", "0", "-1"], 2, "The child gets 0, which is how it knows it is the child. The parent gets the child's PID."),
    WARN("<b>Fork bomb.</b> A process that forks, whose children also fork, and so on, can use up all the process slots and crash the machine. Forking is cheap, which is exactly why it needs care."),
    NOTE("On a single-core CPU every process competes for the one line of execution. With two cores, two can run truly in parallel. Either way, the parent and child can be scheduled in either order."),
  ]);

  add("p3", "exec: starting another program", "Lecture 7", [
    P("The <code>exec</code> family (<code>execl</code>, <code>execle</code>, <code>execv</code>, <code>execve</code>) starts another program <b>in place of</b> the current one. It is a clean escape from the current program to the start of a new one: the old program is gone."),
    STEP("exec", () => TRACES.exec()),
    LIST([
      "The PID stays the same: it is the same process, running a different program.",
      "If it succeeds, the code after the call never runs. It only returns, with -1, when it fails (for example, a wrong path).",
      "The new program starts with an empty heap. To pass anything over, use the arguments. You do not need to free the old heap.",
    ]),
    P("The usual pattern is <b>fork, then exec in the child</b>: the parent carries on, and the child turns into a new program. That is how a shell runs every command you type."),
    CODE(`
if (execl("/bin/sort", "sort", "myfile", (char *)0) == -1) {
    perror(argv[0]);     // print the system's message for the last error
    exit(1);
}
`),
    QUIZ("execafter", "<code>execl</code> succeeds. Does the next line of the original program run?", ["Yes, straight after", "Only in the child", "No, the original program has been replaced", "Only if it was after a fork"], 2, "On success the whole image is replaced, so the old code, stack and heap no longer exist."),
  ]);

  add("p4", "wait and zombies", "Lecture 7", [
    P("After a fork, the parent can ignore the child or wait for it to finish. <code>wait(&amp;status)</code> waits for any child to exit and returns its PID. <code>waitpid(pid, &amp;status, options)</code> waits for a specific one. The status holds the child's exit value."),
    STEP("wait", () => TRACES.wait()),
    P("A child that has exited but has not been waited for is called a <b>zombie</b>. It is finished, but the kernel keeps its entry so the parent can still collect the exit status. Too many zombies is a resource leak."),
    NOTE("The notes' example is flagged as having issues: it tests <code>pid == parent</code> where it should test the fork result. Try it yourself and see what happens."),
    QUIZ("zombie", "A child exits, but the parent never calls wait. The child is now…", ["Running", "A zombie", "Frozen until the parent exits", "Deleted immediately"], 1, "A finished child whose exit status nobody has collected is a zombie. Calling wait reaps it."),
  ]);

  add("p5", "Signals", "Lecture 5", [
    P("A <b>signal</b> is a soft interrupt: one process can send another a signal with the <code>kill</code> system call, and the OS sends them too (a bad memory access triggers <b>SIGSEGV</b>, a segmentation fault). When a signal arrives, execution is interrupted, a <b>signal handler</b> function you registered is called, and when it returns execution resumes. No code is skipped, only interrupted."),
    LIST([
      "<code>SIGINT</code>: Ctrl+C.",
      "<code>SIGKILL</code>: cannot be caught.",
      "<code>SIGSEGV</code>: invalid memory access.",
      "<code>SIGALRM</code>: the alarm clock set with <code>alarm()</code> went off.",
    ]),
    P("<code>man 7 signal</code> lists the standard ones. You need <code>&lt;signal.h&gt;</code> and <code>&lt;unistd.h&gt;</code>, and the handler must return <code>void</code> and take one <code>int</code>. Step through the notes' example:"),
    STEP("signal", () => TRACES.signal()),
    H("A timeout with SIGALRM"),
    CODE(`
int toolong = 0;
void wakeup(int arg) {
    toolong = 1;
}
int main(void) {
    signal(SIGALRM, wakeup);
    alarm(3);                       // SIGALRM in 3 seconds
    printf("You have 3 seconds to enter a number : ");
    int x;
    scanf("%d", &x);
    if (toolong == 1) {
        printf("Sorry, you took to long\\n");
        return 1;
    }
    return 0;
}
`),
    WARN("<b>Signals can be missed.</b> If another arrives while a handler is running, you can lose it. So keep handlers tiny: set a flag and return. Even <code>printf</code> is expensive and best kept out of a handler."),
    QUIZ("handler", "What should a signal handler mostly do?", ["Run the program's main logic", "Set a flag and return quickly", "Call exit immediately", "Allocate memory"], 1, "Handlers interrupt the main flow and can cause signals to be missed, so they should do the minimum, usually setting a flag that the main code checks."),
  ]);

  add("p6", "Pipes between processes", "Lecture 8", [
    P("Processes sometimes need to cooperate and exchange information. There are two broad ways: <b>shared memory</b>, and <b>message passing</b> (signals, files, pipes, sockets). Pipes are the simplest."),
    P("Low-level I/O works on <b>file descriptors</b>: small integers naming open files. Every process starts with 0 as standard input, 1 as standard output and 2 as standard error, so the next free number is 3."),
    CODE(`
int pipe(int filedes[2]);
// filedes[0] is the read end
// filedes[1] is the write end
// returns 0 on success, -1 on failure
`),
    LIST([
      "A pipe is <b>one-way</b>: what is written into <code>filedes[1]</code> can be read from <code>filedes[0]</code>.",
      "The data lives in a buffer in the kernel.",
      "<code>read</code> on an empty pipe <b>blocks</b> until data arrives. <code>write</code> to a full pipe blocks until the reader catches up.",
      "A parent creates the pipe <b>before</b> the fork, so the child inherits both ends.",
    ]),
    STEP("pipe", () => TRACES.pipe()),
    P("For two-way conversation you need two pipes: one parent-to-child, one child-to-parent. The shell's own <code>|</code> is the same idea: it connects one program's output to another's input."),
    TASKS([
      { id: "shellpipe", text: "Use a shell pipe: <code>echo hello world | wc -w</code>", check: sh => ran(sh, /echo.*\|\s*wc\s+-w/, h => h.out.trim() === "2") },
    ]),
    QUIZ("pipeend", "To send data through a pipe, you <code>write</code> to…", ["filedes[0]", "filedes[1]", "either end", "file descriptor 0"], 1, "filedes[1] is the write end and filedes[0] is the read end."),
  ]);

  const TREE = {
    title: "COMP2017",
    parts: [
      {
        title: "Part I · C and Memory",
        chunks: [
          { title: "Unix and the shell", ref: "Tutorial 1, Lecture 1", lessons: ["u1", "u2", "u3", "u4", "u5", "u6"] },
          { title: "Pointers and memory", ref: "Lectures 2 to 4", lessons: ["m1", "m2", "m3", "m4", "m5", "m6"] },
          { title: "Function pointers, I/O, linking", ref: "Lectures 5 and 6", soon: ["Function pointers", "Low-level file I/O", "Preprocessor and headers", "Linking and shared libraries"] },
        ],
      },
      {
        title: "Part II · Systems Programming",
        chunks: [
          { title: "Processes", ref: "Lectures 7 and 8", lessons: ["p1", "p2", "p3", "p4", "p5", "p6"] },
          { title: "More IPC", ref: "Lecture 8", soon: ["Files and select()", "Named pipes", "Shared memory with mmap"] },
          { title: "Threads", ref: "Lectures 9 to 11", soon: ["pthreads", "Race conditions", "Mutexes and deadlock", "Semaphores and condition variables"] },
          { title: "Parallel performance", ref: "Lecture 12", soon: ["Load balancing", "Cache lines and scalability"] },
        ],
      },
    ],
  };

  g.LESSONS = LESSONS;
  g.TREE = TREE;
})(window);
