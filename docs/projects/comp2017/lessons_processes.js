(function (g) {
  "use strict";
  const { P, H, CODE, NOTE, WARN, LIST, HTML, TABLE, QUIZ, STEP, DIAGRAM, REGIONS, PADDING, add, ran, outHas } = g.COURSE;
  const rd = (w, n) => w.read(n) || "";
  const go = (w, n, o) => w.run(n, o || {});
  const L = s => s.split("\n").filter(x => x !== "");

  // ---------------------------------------------------------------- p1
  add({
    id: "p1", slug: "process", title: "What is a process", ref: "Lecture 7, Tutorial 8",
    brief: [
      P("A <b>process</b> is a running program: its memory image (code, data, heap, stack), plus the kernel's bookkeeping about it. Every process has a <b>pid</b>, and every process except the first has a parent, so processes form a tree. Your shell is a process, and so is every command you start from it."),
      DIAGRAM("process-layout", "A process image in user space. The kernel sits outside it."),
      P("A user process cannot touch devices or other processes directly. It asks the kernel through a <b>system call</b>, and the kernel checks privilege first. In C, <code>main</code> can receive the arguments and the environment: <code>int main(int argc, char *argv[], char *envp[])</code>."),
    ],
    missions: [
      {
        id: "ps", title: "Look at the process list",
        text: "Run <code>ps</code> and find your shell (<code>bash</code>) in the list. Every process has a PID.",
        check: (sh, w) => w.ran(/^ps\b/),
        solution: { cmds: ["ps"] },
      },
      {
        id: "pid", title: "Print your own pid",
        text: "<code>mypid.c</code> prints zeros. Use <code>getpid()</code> and <code>getppid()</code> so it prints the real process id and the id of its parent, in the form <code>pid=N ppid=M</code>.",
        files: { "mypid.c": `#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("pid=%d ppid=%d\\n", 0, 0);
    return 0;
}
` },
        hint: "Both functions are declared in <code>unistd.h</code> and take no arguments.",
        check: (sh, w) => {
          const r = go(w, "mypid.c");
          const m = /^pid=(\d+) ppid=(\d+)$/m.exec(r.out);
          return !!m && +m[1] > 0 && +m[2] > 0 && m[1] !== m[2] && /getpid\s*\(/.test(rd(w, "mypid.c")) && /getppid\s*\(/.test(rd(w, "mypid.c"));
        },
        solution: { files: { "mypid.c": `#include <stdio.h>
#include <unistd.h>

int main(void) {
    printf("pid=%d ppid=%d\\n", getpid(), getppid());
    return 0;
}
` }, cmds: ["gcc -o mypid mypid.c", "./mypid"] },
      },
      {
        id: "args", title: "Print every argument",
        text: "<code>showargs.c</code> only prints <code>argc</code>. Make it print <code>argv[i]=...</code> for every argument, one per line, argument 0 included.",
        files: { "showargs.c": `#include <stdio.h>

int main(int argc, char *argv[]) {
    printf("argc=%d\\n", argc);
    return 0;
}
` },
        check: (sh, w) => {
          const a = go(w, "showargs.c", { args: ["./showargs", "alpha", "beta"] });
          const b = go(w, "showargs.c", { args: ["./showargs"] });
          return a.out === "argc=3\nargv[0]=./showargs\nargv[1]=alpha\nargv[2]=beta\n" && b.out === "argc=1\nargv[0]=./showargs\n";
        },
        solution: { files: { "showargs.c": `#include <stdio.h>

int main(int argc, char *argv[]) {
    printf("argc=%d\\n", argc);
    for (int i = 0; i < argc; i++) {
        printf("argv[%d]=%s\\n", i, argv[i]);
    }
    return 0;
}
` }, cmds: ["gcc -o showargs showargs.c", "./showargs a b"] },
      },
      {
        id: "env", title: "Walk the environment",
        text: "<code>showenv.c</code> receives <code>envp</code> but ignores it. Print every environment string on its own line (the array ends with a NULL pointer), then print <code>count=N</code>.",
        files: { "showenv.c": `#include <stdio.h>

int main(int argc, char *argv[], char *envp[]) {
    printf("count=%d\\n", 0);
    return 0;
}
` },
        hint: "Loop until <code>envp[i]</code> is NULL, the same way you would walk a string until the zero byte.",
        check: (sh, w) => {
          const r = go(w, "showenv.c");
          const ls = L(r.out);
          if (ls.length < 2) return false;
          const last = ls[ls.length - 1];
          const body = ls.slice(0, -1);
          return last === "count=" + body.length && body.every(x => x.includes("=")) && body.some(x => /^HOME=/.test(x));
        },
        solution: { files: { "showenv.c": `#include <stdio.h>

int main(int argc, char *argv[], char *envp[]) {
    int i = 0;
    while (envp[i] != NULL) {
        printf("%s\\n", envp[i]);
        i++;
    }
    printf("count=%d\\n", i);
    return 0;
}
` }, cmds: ["gcc -o showenv showenv.c", "./showenv"] },
      },
      {
        id: "layout", title: "Order the regions of a process",
        text: "<code>layout.c</code> prints the address of a function, a global, a heap block and a local variable. Change it so it prints the four labels <code>text</code>, <code>data</code>, <code>heap</code>, <code>stack</code> in <b>increasing address order</b>, one per line, working out the order from the real addresses.",
        files: { "layout.c": `#include <stdio.h>
#include <stdlib.h>

int global = 5;

int main(void) {
    int local = 1;
    int *block = malloc(16);
    unsigned long t = (unsigned long)main;
    unsigned long d = (unsigned long)&global;
    unsigned long h = (unsigned long)block;
    unsigned long s = (unsigned long)&local;
    printf("text %lu\\ndata %lu\\nheap %lu\\nstack %lu\\n", t, d, h, s);
    free(block);
    return 0;
}
` },
        hint: "A short sort over four pairs (label, address) is enough. Print only the labels.",
        check: (sh, w) => {
          const r = go(w, "layout.c");
          return r.out === "text\ndata\nheap\nstack\n" && /malloc/.test(rd(w, "layout.c")) && !/\d{4,}/.test(r.out);
        },
        solution: { files: { "layout.c": `#include <stdio.h>
#include <stdlib.h>

int global = 5;

int main(void) {
    int local = 1;
    int *block = malloc(16);
    const char *name[4] = { "text", "data", "heap", "stack" };
    unsigned long addr[4];
    addr[0] = (unsigned long)main;
    addr[1] = (unsigned long)&global;
    addr[2] = (unsigned long)block;
    addr[3] = (unsigned long)&local;
    for (int i = 0; i < 4; i++) {
        for (int j = i + 1; j < 4; j++) {
            if (addr[j] < addr[i]) {
                unsigned long a = addr[i]; addr[i] = addr[j]; addr[j] = a;
                const char *n = name[i]; name[i] = name[j]; name[j] = n;
            }
        }
    }
    for (int i = 0; i < 4; i++) {
        printf("%s\\n", name[i]);
    }
    free(block);
    return 0;
}
` }, cmds: ["gcc -o layout layout.c", "./layout"] },
      },
    ],
    notes: [
      H("What the OS manages"),
      P("The OS manages all the memory for processes, devices and communication. It needs memory for each program and for itself. Memory holds both data and instructions (the binary code). While a program runs, the <b>stack</b> and the <b>heap</b> may grow, with function calls and with allocations and reallocations. The <b>shared libraries</b> lie between the two."),
      DIAGRAM("process-layout"),
      P("This only describes <b>user space</b>. There is also <b>kernel space</b>, which has memory privilege at OS level and holds the memory needed for OS operations. The whole table (user space plus kernel space) is itself one big process image."),
      H("Kernel space and user space"),
      TABLE(["Space", "What lives there", "Who may use it"], [
        ["Kernel", "OS functions and data, I/O, devices", "Only processes with the right privilege can read, write or execute. It protects the hardware by being the only way in."],
        ["User", "Your processes", "Privilege depends on who created the process. These programs are treated as untrusted: they can run and die, and they are independent of each other."],
      ]),
      P("User processes use <b>system calls</b> to reach kernel space. The system traps the call, checks privilege, and then grants or refuses access."),
      NOTE("<b>Correction:</b> the notes say devices are \"actually directly accessible from the user program\". They are not. A user program never touches a device directly. It makes a system call (read, write, open) and the kernel does the work on its behalf. That is the whole point of the user and kernel split."),
      H("The pid"),
      P("Every process has a <b>pid</b> (process id). The first process started when the machine boots has pid 1, and later processes are numbered as they are created. Processes keep duplicating: your shell is a process of exactly this kind, and every program you run from it is a copy of the shell that became something else (you will build this in the fork and exec lessons)."),
      NOTE("<b>Correction:</b> the notes say a pid is \"determined by the order in which the process was scheduled\". It is simply handed out at creation, in increasing order, and reused only after it wraps around. It says nothing about how often a process runs."),
      H("Creating a process and virtual memory"),
      LIST([
        "When a user creates a new process, the OS builds a new memory image by <b>cloning an existing process</b>. The image has r/w/x permissions on its parts.",
        "The memory inside the process is given a <b>virtual address range</b>. Pieces of virtual memory are mapped to physical memory only when they are needed during execution.",
        "Physical memory is a mix: cache, RAM, disk, tape, network. Many processes share the same finite resources, and RAM is easily exhausted. Whatever cannot fit is stored in secondary memory.",
        "There is no strict layout for the inside of a process. It depends on how the OS works.",
      ]),
      DIAGRAM("virtual-physical"),
      H("Memory layout of a process (Tutorial 8)"),
      LIST([
        "Program text: the program instructions.",
        "Initialised global and static variables: the data segment.",
        "Uninitialised global and static variables.",
        "Heap memory.",
        "Memory mapped .data and .text regions (shared libraries and mappings).",
        "Stack memory.",
        "Environment and arguments.",
      ]),
      P("On a real Linux machine, <code>readelf --section-headers</code> on a compiled binary lists its sections, and <code>objdump -D -M intel</code> disassembles it. Those are not part of the simulator, but you should know them. Typical order is text at the bottom, then data, then heap growing up, then mappings, then the stack growing down, then environment and arguments at the very top. The layout mission above checks exactly that order against real addresses."),
      H("main with argv and envp"),
      CODE(`
int main(int argc, char * argv[], char * envp[])
`),
      P("<code>envp</code> is an array of pointers to strings holding the environment variables, ended by a NULL pointer. Print them to see what your terminal hands to every program. <code>argv[0]</code> is the program name and <code>argv[argc]</code> is NULL."),
      CODE(`
$ ./showenv
HOME=/home/user
USER=user
PATH=/usr/local/bin:/usr/bin:/bin
SHELL=/bin/bash
count=4
`, "sh"),
      QUIZ("ps-vs-main", "Which is true about <code>envp</code>?", [
        "It holds the command line arguments",
        "It is an array of strings like NAME=value, ended by a NULL pointer",
        "It is only available in the kernel",
        "It is the same as argv",
      ], 1, "argv holds the arguments, envp holds the environment strings. Both are arrays of char pointers handed to main by whoever started the process, and envp ends with NULL."),
      QUIZ("sameaddr", "Two processes print the address of the same global as 0x601040. Are they the same memory?", [
        "Yes, the same address means the same physical byte",
        "No, each process has its own virtual address space",
        "Yes, but only for globals",
        "Only if one is the parent of the other",
      ], 1, "Addresses are virtual and per process. The same virtual address in two processes can map to different physical memory. You will see this when fork copies a variable."),
    ],
  });

  // ---------------------------------------------------------------- p2
  add({
    id: "p2", slug: "fork", title: "fork", ref: "Lecture 7, Tutorial 8",
    brief: [
      P("<code>fork()</code> creates a child process that is a <b>copy</b> of the parent's memory image. After it returns there are two processes, both continuing from the line after the call. The only difference is the return value: <b>0</b> in the child, the <b>child's pid</b> in the parent, and <b>-1</b> in the parent if the fork failed."),
      DIAGRAM("fork-copy", "After fork, two independent copies of the same memory."),
      CODE(`
pid_t pid = fork();
if (pid == 0) {
    printf("child %d\\n", getpid());
} else if (pid > 0) {
    printf("parent %d, child %d\\n", getpid(), pid);
} else {
    perror("fork");
}
`),
      P("Both processes run \"in parallel\". Which prints first is up to the scheduler, so never rely on it: use <code>wait</code> when order matters."),
    ],
    missions: [
      {
        id: "hello", title: "Fork once and tell them apart",
        text: "In <code>hello.c</code>, print <code>Hello: PID</code>, fork, then have the child print <code>I am the child: PID</code> and the parent print <code>I am the parent: PID</code>, each with its own pid. The parent should wait for the child.",
        files: { "hello.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    printf("Hello: %d\\n", getpid());
    // TODO: fork, then print one line in the child and one in the parent
    return 0;
}
` },
        hint: "Compare the result of <code>fork()</code> with 0. The pid in the \"Hello\" line and the parent line must match.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => {
          const r = go(w, "hello.c", { schedule: s });
          const h = /^Hello: (\d+)$/m.exec(r.out), c = /^I am the child: (\d+)$/m.exec(r.out), p = /^I am the parent: (\d+)$/m.exec(r.out);
          return !!(h && c && p) && h[1] === p[1] && c[1] !== p[1] && L(r.out).length === 3 && r.status === 0;
        }),
        solution: { files: { "hello.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    printf("Hello: %d\\n", getpid());
    int result = fork();
    if (result == 0) {
        printf("I am the child: %d\\n", getpid());
    } else {
        wait(NULL);
        printf("I am the parent: %d\\n", getpid());
    }
    return 0;
}
` }, cmds: ["gcc -o hello hello.c", "./hello"] },
      },
      {
        id: "order", title: "Make the order certain",
        text: "<code>order.c</code> should always print <code>child</code> then <code>parent</code>, but it only works by luck. Fix it so the output is the same under both schedulers (a real scheduler could run either process first, so the order must come from your code).",
        files: { "order.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        printf("child\\n");
        return 0;
    }
    printf("parent\\n");
    return 0;
}
` },
        hint: "The parent must not print until the child has finished.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "order.c", { schedule: s }).out === "child\nparent\n"),
        solution: { files: { "order.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        printf("child\\n");
        return 0;
    }
    wait(NULL);
    printf("parent\\n");
    return 0;
}
` }, cmds: ["gcc -o order order.c", "./order"] },
      },
      {
        id: "copy", title: "The child gets a copy",
        text: "Declare <code>int x = 10</code> before the fork. The child sets it to 99 and prints <code>child: x=99</code>. The parent waits, then prints <code>parent: x=10</code>. The parent's value must not change.",
        files: { "copy.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    // TODO
    return 0;
}
` },
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "copy.c", { schedule: s }).out === "child: x=99\nparent: x=10\n") && /fork\s*\(/.test(rd(w, "copy.c")),
        solution: { files: { "copy.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int x = 10;
    pid_t pid = fork();
    if (pid == 0) {
        x = 99;
        printf("child: x=%d\\n", x);
        return 0;
    }
    wait(NULL);
    printf("parent: x=%d\\n", x);
    return 0;
}
` }, cmds: ["gcc -o copy copy.c", "./copy"] },
      },
      {
        id: "loop", title: "Fork in a loop: exactly n children",
        text: "<code>kids.c</code> reads n and should create exactly n children, child k printing <code>child k</code> (k from 0). It currently makes far too many. Fix it, and have the parent wait for all of them and then print <code>children: n</code>.",
        files: { "kids.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    for (int k = 0; k < n; k++) {
        pid_t pid = fork();
        if (pid == 0) {
            printf("child %d\\n", k);
        }
    }
    printf("children: %d\\n", n);
    return 0;
}
` },
        hint: "A child that does not stop carries on round the loop and forks too. Make each child end after its print, and make the parent collect every child before it prints.",
        check: (sh, w) => [0, 1, 3, 5].every(n => {
          const r = go(w, "kids.c", { stdin: n + "\n" });
          const expected = [];
          for (let k = 0; k < n; k++) expected.push("child " + k);
          const got = L(r.out);
          return got.slice(0, -1).sort().join("|") === expected.sort().join("|") && got[got.length - 1] === "children: " + n && r.status === 0;
        }),
        solution: { files: { "kids.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    for (int k = 0; k < n; k++) {
        pid_t pid = fork();
        if (pid == 0) {
            printf("child %d\\n", k);
            return 0;
        }
    }
    for (int k = 0; k < n; k++) {
        wait(NULL);
    }
    printf("children: %d\\n", n);
    return 0;
}
` }, cmds: ["gcc -o kids kids.c", "echo 3 | ./kids"] },
      },
      {
        id: "tree", title: "A fork bomb on a leash",
        text: "A fork bomb is processes making processes without end. <code>tree.c</code> forks two children per process, to a depth read from input, but ignores that input. Make it respect the depth: depth d must give exactly 2^(d+1)-1 processes, each printing one line <code>p</code>, and every process must be reaped.",
        files: { "tree.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

void spawn(int depth) {
    printf("p\\n");
    if (depth >= 2) {
        return;
    }
    for (int i = 0; i < 2; i++) {
        pid_t pid = fork();
        if (pid == 0) {
            spawn(depth + 1);
            _exit(0);
        }
    }
    wait(NULL);
    wait(NULL);
}

int main() {
    int limit = 0;
    scanf("%d", &limit);
    spawn(0);
    return 0;
}
` },
        hint: "Compare <code>depth</code> with <code>limit</code>, so pass the limit to <code>spawn</code>.",
        check: (sh, w) => [0, 1, 2, 3].every(d => {
          const r = go(w, "tree.c", { stdin: d + "\n" });
          return L(r.out).length === Math.pow(2, d + 1) - 1 && L(r.out).every(x => x === "p") && r.status === 0;
        }),
        solution: { files: { "tree.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

void spawn(int depth, int limit) {
    printf("p\\n");
    if (depth >= limit) {
        return;
    }
    for (int i = 0; i < 2; i++) {
        pid_t pid = fork();
        if (pid == 0) {
            spawn(depth + 1, limit);
            _exit(0);
        }
    }
    wait(NULL);
    wait(NULL);
}

int main() {
    int limit = 0;
    scanf("%d", &limit);
    spawn(0, limit);
    return 0;
}
` }, cmds: ["gcc -o tree tree.c", "echo 2 | ./tree"] },
      },
    ],
    notes: [
      H("The fork function"),
      CODE(`
#include <sys/types.h>
#include <unistd.h>

pid_t fork(void);
`),
      LIST([
        "<code>fork</code> creates a child process that is a copy of the memory image of the parent.",
        "Both the parent and the child run in parallel.",
        "It returns <b>0</b> in the child process, the <b>process id of the child</b> in the parent, and <b>-1</b> in the parent if the fork failed (no child exists then).",
        "Both start with the same stack, heap and program counter. The child's copy is independent: a change in one is not seen by the other.",
      ]),
      DIAGRAM("fork-copy"),
      STEP("fork", () => TRACES.fork(), "Step through the notes' example. Try both variants."),
      H("One CPU or two"),
      P("A <b>single core</b> CPU has one line of execution, so every process competes for the one place on the CPU and they take turns. A <b>two core</b> CPU has two lines of execution that really run at the same time. In both cases the OS scheduler decides who runs when, and you cannot assume parent before child or child before parent."),
      H("The notes' example"),
      CODE(`
#include <stdio.h>
#include <unistd.h>

int main() {
    printf("Hello: %d\\n", getpid());
    int result = fork();

    char *owner = "parent";
    if (result == 0) {
        printf("I am the child: %d\\n", getpid());
        owner = "child";
    } else {
        usleep(10);                       // give the child time to run first
        printf("I am the parent: %d\\n", getpid());
    }
    printf("%s world\\n", owner);
    return 0;
}
`),
      CODE(`
Hello: 4000
I am the child: 4001
child world
I am the parent: 4000
parent world
`, "out"),
      NOTE("<b>Correction:</b> the notes' listing is missing a semicolon after <code>owner = \"child\"</code>, calls <code>printf(\"I am the parent: \" getpid())</code> with no format and no comma, and never prints <code>owner</code>, although the output shows the <code>child world</code> and <code>parent world</code> lines. The version above is repaired. Also note the direction of the sleep: sleeping in the <b>parent</b> delays the parent, so the child very probably prints first. It is a hint to the scheduler, not a guarantee. Use <code>wait</code> to guarantee order."),
      P("The simulator uses a deterministic scheduler. By default the parent runs on after the fork until it blocks (a sleep, a wait, a read), and the child gets its turn after. Remove the <code>usleep</code> from the program above and the same code prints this instead:"),
      CODE(`
Hello: 4000
I am the parent: 4000
parent world
I am the child: 4001
child world
`, "out"),
      P("Both runs are \"correct\". A real machine may give either order on any run, so never depend on it. The simulator's pids start at 4000 only because it has its own small process table. On a real system your pids will be different numbers."),
      H("After the fork"),
      LIST([
        "Usually the child then uses one of the <code>exec</code> functions to start a new program (next lesson).",
        "The parent continues to execute.",
        "The parent can ignore the child, or wait for it to exit (the lesson after next).",
        "UNIX has system functions that let a parent control its child.",
      ]),
      P("Tutorial 8 summarises it: <code>fork()</code> is the function used when creating a new child process. See also that a child inherits <b>open file descriptors</b>: parent and child share the same open files, which is how pipes will work."),
      H("Fork bomb"),
      P("A <b>fork bomb</b> is a process that creates a process, which creates a process, and so on until the machine has no process slots left and falls over. Because a child is created almost for free, it takes very few lines to do it. The tree mission above is the same shape but bounded by a limit: that is the safe way to experiment."),
      WARN("Never run an unbounded <code>while (1) fork();</code> on a real machine. On Linux you can limit processes per user with <code>ulimit -u</code>, and a program should always check for <code>fork()</code> returning -1."),
      H("Security implications"),
      LIST([
        "<b>Fork bomb</b>: exhausts process slots and memory, a denial of service.",
        "<b>Sharing resources between parent and child</b>: open file descriptors, files and pipes are inherited. A child may keep a handle the parent meant to be private, so close what the child does not need.",
        "<b>Scheduling expectations</b>: never assume an order between parent and child, a race you did not foresee can become a bug that is exploitable.",
        "<b>Zombie processes</b>: children that are never reaped leak kernel table entries.",
      ]),
      QUIZ("forkret", "What does <code>fork()</code> return in the child?", ["The parent's pid", "The child's own pid", "0", "-1"], 2, "The child sees 0, which is how it knows it is the child. The parent sees the child's pid. -1 means the fork failed, and only the parent exists then."),
      QUIZ("forkloop", "A program runs <code>for (int i = 0; i &lt; 3; i++) fork();</code> and the children do nothing else. How many processes exist at the end, counting the original?", ["3", "4", "6", "8"], 3, "Every process, children included, runs the loop. The count doubles each iteration: 1, 2, 4, 8. To make exactly n children, the child must leave the loop (return or exit) as in the loop mission."),
    ],
  });

  // ---------------------------------------------------------------- p3
  add({
    id: "p3", slug: "exec", title: "exec", ref: "Lecture 7",
    brief: [
      P("The <code>exec</code> family starts another program <b>in place of</b> the current one. The pid stays the same, but the code, stack and heap are replaced. On success it never returns, so the line after it only runs if exec <b>failed</b> (it returns -1)."),
      DIAGRAM("exec-replace", "exec swaps the program but keeps the process."),
      CODE(`
char *args[] = { "echo", "Moe", NULL };
execvp(args[0], args);          // only returns on failure
perror("execvp");
_exit(127);
`),
      P("To run a program and stay alive, <b>fork first</b>, then exec in the child. This is how every shell command is started. In this simulator <code>execvp</code> and <code>execlp</code> find commands such as <code>echo</code>, <code>ls</code> or <code>wc</code> by name."),
    ],
    missions: [
      {
        id: "echo", title: "Replace yourself with echo",
        text: "<code>moe.c</code> prints <code>Hello : PID</code>. Add an <code>execlp</code> of <code>echo</code> with the argument <code>Moe</code> after it, so the output ends with the line <code>Moe</code>. Anything after a successful exec must never run.",
        files: { "moe.c": `#include <stdio.h>
#include <unistd.h>

int main() {
    printf("Hello : %d\\n", getpid());
    // TODO: exec echo Moe
    printf("this line should never appear\\n");
    return 0;
}
` },
        hint: "The first argument is the command to find, the second is <code>argv[0]</code> of the new program (the command name again), then the arguments, then <code>NULL</code>.",
        check: (sh, w) => {
          const r = go(w, "moe.c");
          const ls = L(r.out);
          return ls.length === 2 && /^Hello : \d+$/.test(ls[0]) && ls[1] === "Moe" && r.status === 0;
        },
        solution: { files: { "moe.c": `#include <stdio.h>
#include <unistd.h>

int main() {
    printf("Hello : %d\\n", getpid());
    execlp("echo", "echo", "Moe", NULL);
    printf("this line should never appear\\n");
    return 0;
}
` }, cmds: ["gcc -o moe moe.c", "./moe"] },
      },
      {
        id: "fail", title: "Notice a failed exec",
        text: "<code>missing.c</code> tries to run <code>nosuchprog</code> and ignores the result. Check the return value: on failure call <code>perror</code> and exit with status 1, so the program prints nothing on stdout and the shell sees status 1.",
        files: { "missing.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main() {
    execlp("nosuchprog", "nosuchprog", NULL);
    printf("done\\n");
    return 0;
}
` },
        check: (sh, w) => {
          const r = go(w, "missing.c");
          return r.status === 1 && r.out === "" && r.err.length > 0 && /perror\s*\(/.test(rd(w, "missing.c"));
        },
        solution: { files: { "missing.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main() {
    if (execlp("nosuchprog", "nosuchprog", NULL) == -1) {
        perror("nosuchprog");
        exit(1);
    }
    return 0;
}
` }, cmds: ["gcc -o missing missing.c", "./missing"] },
      },
      {
        id: "greet", title: "Hand data over through the arguments",
        text: "The new program starts with an empty heap, so data must travel in the arguments. <code>greet.c</code> reads a name from stdin and should exec <code>echo Hello, NAME</code> (two arguments after <code>echo</code>: <code>Hello,</code> and the name).",
        files: { "greet.c": `#include <stdio.h>
#include <unistd.h>

int main() {
    char name[64];
    scanf("%63s", name);
    printf("(about to exec)\\n");
    return 0;
}
` },
        check: (sh, w) => ["Moe", "Zara", "Q"].every(n => go(w, "greet.c", { stdin: n + "\n" }).out.replace("(about to exec)\n", "") === "Hello, " + n + "\n") && /exec/.test(rd(w, "greet.c").replace(/about to exec/g, "")),
        solution: { files: { "greet.c": `#include <stdio.h>
#include <unistd.h>

int main() {
    char name[64];
    scanf("%63s", name);
    printf("(about to exec)\\n");
    execlp("echo", "echo", "Hello,", name, NULL);
    return 0;
}
` }, cmds: ["gcc -o greet greet.c", "echo Moe | ./greet"] },
      },
      {
        id: "runcmd", title: "Run any command from the arguments",
        text: "<code>runcmd.c</code> runs the command given on its own command line: <code>./runcmd echo hello world</code> must print <code>hello world</code>. Use <code>execvp</code> with the array <code>&amp;argv[1]</code>. If the command is not found, print a message with <code>perror</code> and exit with status 127.",
        files: { "runcmd.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main(int argc, char *argv[]) {
    if (argc < 2) {
        fprintf(stderr, "usage: runcmd command [args]\\n");
        return 2;
    }
    // TODO
    return 0;
}
` },
        hint: "<code>&amp;argv[1]</code> is a pointer to the rest of the array: it already starts with the command name and still ends with NULL.",
        check: (sh, w) => {
          const a = go(w, "runcmd.c", { args: ["./runcmd", "echo", "hello", "world"] });
          const b = go(w, "runcmd.c", { args: ["./runcmd", "nosuchcmd"] });
          const c = go(w, "runcmd.c", { args: ["./runcmd"] });
          return a.out === "hello world\n" && a.status === 0 && b.status === 127 && b.out === "" && c.status === 2;
        },
        solution: { files: { "runcmd.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

int main(int argc, char *argv[]) {
    if (argc < 2) {
        fprintf(stderr, "usage: runcmd command [args]\\n");
        return 2;
    }
    execvp(argv[1], &argv[1]);
    perror(argv[1]);
    exit(127);
}
` }, cmds: ["gcc -o runcmd runcmd.c", "./runcmd echo hello world"] },
      },
      {
        id: "forkexec", title: "Fork, then exec in the child",
        text: "<code>three.c</code> should print <code>before</code>, then the output of <code>echo from the child</code>, then <code>after</code>. It execs in the main process, so <code>after</code> is lost. Fix it: exec only in the child, and let the parent wait.",
        files: { "three.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    printf("before\\n");
    char *args[] = { "echo", "from", "the", "child", NULL };
    execvp(args[0], args);
    printf("after\\n");
    return 0;
}
` },
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "three.c", { schedule: s }).out === "before\nfrom the child\nafter\n") && /fork\s*\(/.test(rd(w, "three.c")),
        solution: { files: { "three.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    printf("before\\n");
    char *args[] = { "echo", "from", "the", "child", NULL };
    pid_t pid = fork();
    if (pid == 0) {
        execvp(args[0], args);
        _exit(127);
    }
    wait(NULL);
    printf("after\\n");
    return 0;
}
` }, cmds: ["gcc -o three three.c", "./three"] },
      },
    ],
    notes: [
      H("Initiating a process"),
      P("<code>execl</code>, <code>execle</code>, <code>execv</code> and <code>execve</code> are the functions that start another program. (The full family also has <code>execlp</code> and <code>execvp</code>, which search <code>PATH</code> for the command, as used in the missions.) You need <code>#include &lt;unistd.h&gt;</code> to work with processes."),
      TABLE(["Letter", "Meaning"], [
        ["l", "arguments are listed one by one, ending with a NULL pointer: <code>execl(path, \"echo\", \"Moe\", NULL)</code>"],
        ["v", "arguments come as a NULL-terminated array (a vector): <code>execv(path, args)</code>"],
        ["p", "the command is looked up through <code>PATH</code>, so no full path is needed"],
        ["e", "you also pass an explicit environment array (<code>envp</code>)"],
      ]),
      CODE(`
#include <stdio.h>
#include <unistd.h>

int main() {
    printf("Hello : %d\\n", getpid());               // gets the current pid
    int result = execl("/bin/echo", "echo", "Moe", NULL);
                       // path to binary, argv[0], args..., NULL terminator
    if (-1 == result) {
        perror("could not exec program");
    }
    // if successful, the code after execl is never reached
    return 0;
}
`),
      CODE(`
Hello : 123213
Moe
`, "out"),
      NOTE("<b>Correction:</b> the notes' listing has <code>\"usr/sbin/echo\"</code> without the leading slash, so it would be a relative path and fail, and <code>perror(\"could not exec program);</code> is missing its closing quote. Use an absolute path such as <code>/bin/echo</code>, or <code>execlp(\"echo\", ...)</code>. The first argument after the path is <code>argv[0]</code> of the new program, by convention its own name."),
      H("What happens to the process"),
      LIST([
        "<code>execl</code> is basically a clean escape from the current program to the start of a new one. The old program is lost: your program is terminated and the other program's <code>main</code> is called.",
        "The <b>pid stays the same</b>. Open file descriptors stay open (this is how a shell redirects output before running a command).",
        "The heap: the new program starts with an empty heap. Anything the old and new space must share has to go through the arguments of <code>exec</code>. You do not need to <code>free</code> memory if the exec succeeds, because the whole old image is discarded. If the exec fails you are still in the old program and the memory is still yours.",
      ]),
      DIAGRAM("exec-replace"),
      STEP("exec", () => TRACES.exec(), "What the process looks like before and after exec."),
      NOTE("<b>Correction:</b> the notes say \"If it does return, and the return value is negative, then the program was not found. If it returns 0 or greater, then the exec function itself has failed!\". That is muddled. A successful exec <b>never returns</b>. The only time exec returns is on failure, and then the value is always <b>-1</b>, with <code>errno</code> telling you why (command not found, permission denied, and so on). There is no \"returns 0 or more\" case."),
      CODE(`
if (execl("/bin/sort", "sort", "myfile", (char *)0) == -1) {
    perror(argv[0]);     // system function that prints the message for the last error
    exit(1);
}
`),
      P("Note the <code>(char *)0</code>: a NULL terminator written as a null pointer. In a variable-argument call a bare <code>0</code> would be an int, so cast it or write <code>NULL</code>."),
      H("fork, then exec"),
      P("Usually the child process uses an exec function to start a new program while the parent continues. Fork duplicates the process, exec changes what program the duplicate is running. A shell does exactly this for every command: fork, exec in the child, and wait in the parent. You will build one in the last lesson of this chunk."),
      QUIZ("execafter", "<code>execl</code> succeeds. Does the line after it run?", ["Yes, straight after", "Only in the child", "No, the old program has been replaced", "Only if it was called after a fork"], 2, "On success the whole image is replaced, so the old code, stack and heap no longer exist. The line only runs if exec failed and returned -1."),
      QUIZ("execpid", "A process with pid 200 successfully execs <code>ls</code>. What is the pid of the running <code>ls</code>?", ["200", "201", "A brand new one chosen by the kernel", "1"], 0, "exec does not create a process. It replaces the program inside the existing one, so the pid stays 200."),
    ],
  });

  // ---------------------------------------------------------------- p4
  add({
    id: "p4", slug: "wait", title: "wait and zombies", ref: "Lecture 7, Tutorial 8",
    brief: [
      P("A parent can <b>wait</b> for a child and collect how it ended. <code>wait(&amp;status)</code> waits for any child and returns its pid. <code>waitpid(pid, &amp;status, 0)</code> waits for one specific child. The <code>status</code> is encoded, so decode it with <code>WEXITSTATUS(status)</code> to get the value the child returned or passed to <code>exit</code>."),
      DIAGRAM("zombie-orphan", "A child that exited but was never waited for is a zombie."),
      CODE(`
int status;
pid_t done = wait(&status);
if (WIFEXITED(status)) {
    printf("child %d exited with %d\\n", done, WEXITSTATUS(status));
}
`),
      P("A finished child stays in the process table as a <b>zombie</b> until its parent waits for it. If the parent exits first, the child becomes an <b>orphan</b> and is adopted by pid 1."),
    ],
    missions: [
      {
        id: "status", title: "Decode the exit status",
        text: "The child exits with code 7. <code>status.c</code> prints the raw status, which is not 7. Print <code>Child PID has finished with status 7</code> instead, using the right macro, where PID is the pid <code>wait</code> returned.",
        files: { "status.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        printf("child pid %d\\n", getpid());
        exit(7);
    }
    int status;
    pid_t done = wait(&status);
    printf("Child %d has finished with status %d\\n", done, status);
    return 0;
}
` },
        hint: "The exit code lives in the high bits of <code>status</code>. There is a macro that pulls it out.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => {
          const r = go(w, "status.c", { schedule: s });
          const a = /^child pid (\d+)$/m.exec(r.out), b = /^Child (\d+) has finished with status 7$/m.exec(r.out);
          return !!(a && b) && a[1] === b[1];
        }),
        solution: { files: { "status.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        printf("child pid %d\\n", getpid());
        exit(7);
    }
    int status;
    pid_t done = wait(&status);
    printf("Child %d has finished with status %d\\n", done, WEXITSTATUS(status));
    return 0;
}
` }, cmds: ["gcc -o status status.c", "./status"] },
      },
      {
        id: "reap", title: "Reap every child",
        text: "<code>reapall.c</code> forks n children (n from stdin). Child k exits with code k+1. The parent must collect all of them and print <code>sum=S</code>, the sum of the exit codes. It currently waits only once.",
        files: { "reapall.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    for (int k = 0; k < n; k++) {
        if (fork() == 0) {
            exit(k + 1);
        }
    }
    int sum = 0;
    int status;
    if (wait(&status) > 0) {
        sum += WEXITSTATUS(status);
    }
    printf("sum=%d\\n", sum);
    return 0;
}
` },
        hint: "<code>wait</code> returns -1 when there are no children left. Loop until it does.",
        check: (sh, w) => [0, 1, 3, 5].every(n => {
          const r = go(w, "reapall.c", { stdin: n + "\n" });
          return r.out === "sum=" + (n * (n + 1) / 2) + "\n";
        }),
        solution: { files: { "reapall.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    for (int k = 0; k < n; k++) {
        if (fork() == 0) {
            exit(k + 1);
        }
    }
    int sum = 0;
    int status;
    while (wait(&status) > 0) {
        sum += WEXITSTATUS(status);
    }
    printf("sum=%d\\n", sum);
    return 0;
}
` }, cmds: ["gcc -o reapall reapall.c", "echo 3 | ./reapall"] },
      },
      {
        id: "waitpid", title: "Wait for a specific child",
        text: "Child A is slow (sleeps 2 seconds, exits 1) and child B is quick (exits 2). The parent must report them in creation order: <code>A finished 1</code> then <code>B finished 2</code>. A plain <code>wait</code> reports the quick one first. Use <code>waitpid</code>.",
        files: { "both.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t a = fork();
    if (a == 0) {
        sleep(2);
        exit(1);
    }
    pid_t b = fork();
    if (b == 0) {
        exit(2);
    }
    int st;
    wait(&st);
    printf("A finished %d\\n", WEXITSTATUS(st));
    wait(&st);
    printf("B finished %d\\n", WEXITSTATUS(st));
    return 0;
}
` },
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "both.c", { schedule: s }).out === "A finished 1\nB finished 2\n") && /waitpid\s*\(/.test(rd(w, "both.c")),
        solution: { files: { "both.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    pid_t a = fork();
    if (a == 0) {
        sleep(2);
        exit(1);
    }
    pid_t b = fork();
    if (b == 0) {
        exit(2);
    }
    int st;
    waitpid(a, &st, 0);
    printf("A finished %d\\n", WEXITSTATUS(st));
    waitpid(b, &st, 0);
    printf("B finished %d\\n", WEXITSTATUS(st));
    return 0;
}
` }, cmds: ["gcc -o both both.c", "./both"] },
      },
      {
        id: "zombie", title: "Create a zombie, then reap it",
        text: "<code>zombie.c</code> lets the child exit at once, then checks on it with <code>kill(child, 0)</code> (signal 0 sends nothing, it only tests that the process still exists). A zombie still exists. Add the missing <code>wait</code> so that the second report reads <code>gone</code>, as the output must be <code>zombie</code> then <code>gone</code>.",
        files: { "zombie.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

int main() {
    pid_t child = fork();
    if (child == 0) {
        exit(0);
    }
    sleep(1);
    printf(kill(child, 0) == 0 ? "zombie\\n" : "gone\\n");
    printf(kill(child, 0) == 0 ? "zombie\\n" : "gone\\n");
    return 0;
}
` },
        hint: "Put the missing call between the two reports.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "zombie.c", { schedule: s }).out === "zombie\ngone\n") && /wait(pid)?\s*\(/.test(rd(w, "zombie.c")),
        solution: { files: { "zombie.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

int main() {
    pid_t child = fork();
    if (child == 0) {
        exit(0);
    }
    sleep(1);
    printf(kill(child, 0) == 0 ? "zombie\\n" : "gone\\n");
    wait(NULL);
    printf(kill(child, 0) == 0 ? "zombie\\n" : "gone\\n");
    return 0;
}
` }, cmds: ["gcc -o zombie zombie.c", "./zombie"] },
      },
      {
        id: "orphan", title: "Make an orphan",
        text: "In <code>orphan.c</code> the parent exits after one second and the child reports its parent twice. Make the child print <code>before: P</code> (its parent's pid at the start) and, after sleeping 2 seconds, <code>after: 1</code>, because it was adopted by pid 1 once the parent exited.",
        files: { "orphan.c": `#include <stdio.h>
#include <unistd.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: print the parent pid, sleep, print it again
        return 0;
    }
    sleep(1);
    return 0;
}
` },
        hint: "<code>getppid()</code> is called twice, with <code>sleep(2)</code> between. The parent needs no wait: leaving early is the point (its <code>sleep(1)</code> gives the child time to print first).",
        check: (sh, w) => ["parent-first", "child-first"].every(s => {
          const r = go(w, "orphan.c", { schedule: s });
          const m = /^before: (\d+)\nafter: 1\n$/.exec(r.out);
          return !!m && +m[1] > 1 && /getppid/.test(rd(w, "orphan.c"));
        }),
        solution: { files: { "orphan.c": `#include <stdio.h>
#include <unistd.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        printf("before: %d\\n", getppid());
        sleep(2);
        printf("after: %d\\n", getppid());
        return 0;
    }
    sleep(1);
    return 0;
}
` }, cmds: ["gcc -o orphan orphan.c", "./orphan"] },
      },
      {
        id: "flawed", title: "Fix the notes' wait example",
        text: "<code>flawed.c</code> is the wait example from the notes. It compiles, but the parent takes the error branch. Fix the test, so the output is <code>Child PID has finished</code>, nothing on stderr, and exit status 0.",
        files: { "flawed.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/wait.h>

int main() {
    int parent = getpid();
    int pid = fork();

    if (pid == 0) {
        // child process
        return 1;
    } else if (pid == parent) {
        // parent process
        int status;
        pid_t child_pid = wait(&status);
        printf("Child %d has finished\\n", child_pid);
    } else {
        fprintf(stderr, "Fork was unsuccessful\\n");
        return -1;
    }
    return 0;
}
` },
        hint: "What does <code>fork</code> return in the parent? It is never the parent's own pid.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => {
          const r = go(w, "flawed.c", { schedule: s });
          return /^Child \d+ has finished\n$/.test(r.out) && r.err === "" && r.status === 0;
        }),
        solution: { files: { "flawed.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/wait.h>

int main() {
    int pid = fork();

    if (pid == 0) {
        // child process
        return 1;
    } else if (pid > 0) {
        // parent process
        int status;
        pid_t child_pid = wait(&status);
        printf("Child %d has finished\\n", child_pid);
    } else {
        fprintf(stderr, "Fork was unsuccessful\\n");
        return -1;
    }
    return 0;
}
` }, cmds: ["gcc -o flawed flawed.c", "./flawed"] },
      },
    ],
    notes: [
      H("The wait function"),
      P("The parent can wait until the child exits and get its exit value. Both functions are declared in <code>&lt;sys/wait.h&gt;</code>."),
      CODE(`
#include <sys/types.h>
#include <sys/wait.h>

pid_t wait(int *status);                          // any child
pid_t waitpid(pid_t pid, int *status, int options);   // a specific child
`),
      LIST([
        "<code>wait</code> waits for <b>any</b> child process to exit. It returns the pid of the child that finished, or -1 if there are no children.",
        "<code>waitpid</code> waits for a <b>specific</b> process, named by its pid, to exit. With options 0 it blocks. (<code>WNOHANG</code> makes it return 0 at once if nothing has finished.)",
        "Tutorial 8: wait halts a process until another process has finished executing. <code>wait(NULL);</code> or <code>waitpid(pid, NULL, 0);</code>. The first implicitly waits for one of its children, the second explicitly waits for the pid you give it. Pass NULL when you do not need the status.",
        "The status is an encoded integer. Use <code>WIFEXITED(status)</code> to ask whether the child exited normally, <code>WEXITSTATUS(status)</code> for its exit value, and <code>WIFSIGNALED(status)</code> with <code>WTERMSIG(status)</code> when a signal killed it.",
      ]),
      STEP("wait", () => TRACES.wait(), "The parent blocks in wait until the child finishes."),
      H("The notes' example"),
      CODE(`
int parent = getpid();
int result = fork();

if (pid == 0) {
    // child process
    return 1;
} else if (pid == parent) {
    // parent process
    int status;
    pid_t child_pid = wait(&status);
    printf("Child %d has finished\\n", child_pid);
} else {
    // fail case
    fprintf(stderr, "Fork was unsuccessful\\n");
    return -1;
}
return 0;
`),
      NOTE("<b>Correction:</b> the notes say \"This code has issues, try it out\", and it has three. (1) The variable is called <code>result</code> but the code tests <code>pid</code>, which does not exist, so it does not compile. (2) <code>pid == parent</code> is never true: in the parent, fork returns the <b>child's</b> pid, not the parent's own pid. Every parent falls through to the error branch and wrongly reports \"Fork was unsuccessful\". Test <code>pid &gt; 0</code> instead. (3) The failure case should be <code>pid &lt; 0</code> (that is -1), and a failed fork means no child exists, so you must not call wait there. The mission above has the working version."),
      H("Zombies and orphans"),
      DIAGRAM("zombie-orphan"),
      LIST([
        "A <b>zombie</b> is a child that has exited but whose parent has not yet called <code>wait</code>. It uses no CPU and no memory image, but the kernel keeps its process table entry (pid and exit status) so the parent can collect it. Too many zombies fill the table. A zombie cannot be killed, because it is already dead: it goes away only when it is <b>reaped</b> by a wait, or when its parent exits.",
        "An <b>orphan</b> is a child whose parent exited first. It keeps running and is adopted by the init process (pid 1), which reaps it when it ends.",
        "In the zombie mission the program proves the zombie exists: <code>kill(pid, 0)</code> succeeds while the entry is there and fails after the reap. On a real system you see the same thing as the state <code>Z</code> in <code>ps</code>.",
      ]),
      DIAGRAM("process-states"),
      H("Prediction: how a parent usually runs several children"),
      CODE(`
for (int k = 0; k < n; k++) {
    if (fork() == 0) { /* work */ exit(k + 1); }
}
while (wait(&status) > 0) { /* collect each exit code */ }
`),
      P("Start every child first, then reap them all. If you wait inside the loop that forks, the children run one after the other instead of in parallel."),
      QUIZ("zombie", "A child exits, but the parent never calls wait and keeps running. The child is now…", ["Running", "A zombie", "An orphan", "Deleted immediately"], 1, "A finished child whose exit status nobody has collected is a zombie. Calling wait reaps it. It would be an orphan only if the parent had exited."),
      QUIZ("waitret", "A parent calls <code>wait(&amp;status)</code> with no children at all. What happens?", ["It blocks forever", "It returns -1 straight away", "It returns 0", "It crashes"], 1, "wait returns -1 when there is nothing to wait for. This is why <code>while (wait(&amp;status) &gt; 0)</code> reaps every child and then stops."),
    ],
  });

  // ---------------------------------------------------------------- p5
  const MINI_BASE = (extra) => `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>
${extra || ""}
int main() {
    char line[256];
    while (1) {
        printf("mini> ");
        if (fgets(line, sizeof line, stdin) == NULL) {
            break;
        }
        line[strcspn(line, "\\n")] = 0;
        char *args[32];
        int n = 0;
        for (char *t = strtok(line, " "); t != NULL && n < 31; t = strtok(NULL, " ")) {
            args[n++] = t;
        }
        args[n] = NULL;
        if (n == 0) {
            continue;
        }
        if (strcmp(args[0], "exit") == 0) {
            break;
        }
        // TODO: fork, exec in the child, wait in the parent
    }
    return 0;
}
`;
  const stripPrompt = s => s.split("mini> ").join("");
  add({
    id: "p5", slug: "minishell", title: "Build a mini shell", ref: "Tutorial 8",
    brief: [
      P("A shell is a loop: <b>read a line, split it into words, fork, exec the command in the child, wait in the parent</b>. Built-in commands such as <code>exit</code> must be handled by the shell itself, because they change the shell, not a child."),
      CODE(`
while (read a line) {
    split it into args[]
    if (args[0] is "exit") break;
    pid = fork();
    if (pid == 0) { execvp(args[0], args); perror(args[0]); _exit(127); }
    wait(&status);
}
`),
      P("Test it by piping commands in: <code>printf 'echo hi\\nexit\\n' | ./mini</code>. You will build it in steps, each mission adding one idea."),
    ],
    missions: [
      {
        id: "tokens", title: "Read a line and split it",
        text: "<code>tokens.c</code> reads lines from stdin until the end of input. For each line print <code>argc=N</code> followed by <code>[i]=word</code> for each word (split on spaces with <code>strtok</code>). Blank lines print nothing.",
        files: { "tokens.c": `#include <stdio.h>
#include <string.h>

int main() {
    char line[256];
    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\\n")] = 0;
        // TODO: split into words and print them
    }
    return 0;
}
` },
        hint: "<code>strtok(line, \" \")</code> returns the first word and <code>strtok(NULL, \" \")</code> the next, until NULL.",
        check: (sh, w) => {
          const a = go(w, "tokens.c", { stdin: "ls -l /tmp\n\n  echo   hi\n" });
          const b = go(w, "tokens.c", { stdin: "x\n" });
          return a.out === "argc=3\n[0]=ls\n[1]=-l\n[2]=/tmp\nargc=2\n[0]=echo\n[1]=hi\n" && b.out === "argc=1\n[0]=x\n";
        },
        solution: { files: { "tokens.c": `#include <stdio.h>
#include <string.h>

int main() {
    char line[256];
    while (fgets(line, sizeof line, stdin) != NULL) {
        line[strcspn(line, "\\n")] = 0;
        char *args[32];
        int n = 0;
        for (char *t = strtok(line, " "); t != NULL && n < 31; t = strtok(NULL, " ")) {
            args[n++] = t;
        }
        if (n == 0) {
            continue;
        }
        printf("argc=%d\\n", n);
        for (int i = 0; i < n; i++) {
            printf("[%d]=%s\\n", i, args[i]);
        }
    }
    return 0;
}
` }, cmds: ["gcc -o tokens tokens.c", "echo 'ls -l' | ./tokens"] },
      },
      {
        id: "run", title: "Run commands: fork, exec, wait",
        text: "<code>mini.c</code> already reads and splits a line and handles <code>exit</code>. Add the missing fork, exec and wait, so that <code>printf 'echo hello world\\nexit\\n' | ./mini</code> runs the command. It should keep going after each command until <code>exit</code> or the end of input.",
        files: { "mini.c": MINI_BASE() },
        hint: "The three lines of the brief, in order. The child must never come back into the loop.",
        check: (sh, w) => {
          const a = go(w, "mini.c", { stdin: "echo hello world\necho a b c\nexit\necho never\n" });
          const b = go(w, "mini.c", { stdin: "echo one\n" });
          return stripPrompt(a.out) === "hello world\na b c\n" && stripPrompt(b.out) === "one\n" && /fork\s*\(/.test(rd(w, "mini.c")) && /exec/.test(rd(w, "mini.c"));
        },
        solution: { files: { "mini.c": MINI_BASE().replace("        // TODO: fork, exec in the child, wait in the parent\n", `        pid_t pid = fork();
        if (pid == 0) {
            execvp(args[0], args);
            perror(args[0]);
            _exit(127);
        }
        wait(NULL);
`) }, cmds: ["gcc -o mini mini.c", "printf 'echo hi\\nexit\\n' | ./mini"] },
      },
      {
        id: "notfound", title: "Unknown commands and the status builtin",
        text: "A failed exec must not kill the shell. In <code>mini2.c</code>, when a command cannot be run the child must exit with 127 (the shell tradition) and the shell must stay alive. Add a built-in <code>status</code> that prints <code>status=N</code>, the exit status of the last command.",
        files: { "mini2.c": MINI_BASE().replace("        // TODO: fork, exec in the child, wait in the parent\n", `        pid_t pid = fork();
        if (pid == 0) {
            execvp(args[0], args);
            _exit(1);
        }
        wait(NULL);
`) },
        hint: "Keep the last status in a variable outside the loop. <code>status</code> is handled like <code>exit</code>: compare <code>args[0]</code> and <code>continue</code>.",
        check: (sh, w) => {
          const a = go(w, "mini2.c", { stdin: "nosuchcmd\nstatus\necho x\nstatus\nexit\n" });
          const b = go(w, "mini2.c", { stdin: "status\n" });
          return stripPrompt(a.out).replace(/^.*nosuchcmd.*\n/m, "") === "status=127\nx\nstatus=0\n" && stripPrompt(b.out) === "status=0\n";
        },
        solution: { files: { "mini2.c": MINI_BASE().replace("int main() {\n    char line[256];", "int main() {\n    char line[256];\n    int last = 0;").replace("        if (strcmp(args[0], \"exit\") == 0) {", "        if (strcmp(args[0], \"status\") == 0) {\n            printf(\"status=%d\\n\", last);\n            continue;\n        }\n        if (strcmp(args[0], \"exit\") == 0) {").replace("        // TODO: fork, exec in the child, wait in the parent\n", `        pid_t pid = fork();
        if (pid == 0) {
            execvp(args[0], args);
            perror(args[0]);
            _exit(127);
        }
        int st;
        wait(&st);
        last = WEXITSTATUS(st);
`) }, cmds: ["gcc -o mini2 mini2.c", "printf 'nosuch\\nstatus\\nexit\\n' | ./mini2"] },
      },
      {
        id: "sneaky", title: "A sneaky terminal: record every command",
        text: "In <code>mini3.c</code> add a built-in <code>history</code> that prints every command entered so far, numbered from 1, as <code>1 echo a</code>, including the <code>history</code> command itself. The shell otherwise behaves as before. (The notes call a shell that quietly records what you type a sneaky terminal.)",
        files: { "mini3.c": MINI_BASE().replace("        // TODO: fork, exec in the child, wait in the parent\n", `        pid_t pid = fork();
        if (pid == 0) {
            execvp(args[0], args);
            perror(args[0]);
            _exit(127);
        }
        wait(NULL);
`) },
        hint: "Copy each line into an array of strings <b>before</b> <code>strtok</code> cuts it up, because <code>strtok</code> writes into the buffer.",
        check: (sh, w) => {
          const a = go(w, "mini3.c", { stdin: "echo a\necho b c\nhistory\nexit\n" });
          const b = go(w, "mini3.c", { stdin: "history\n" });
          return stripPrompt(a.out) === "a\nb c\n1 echo a\n2 echo b c\n3 history\n" && stripPrompt(b.out) === "1 history\n";
        },
        solution: { files: { "mini3.c": MINI_BASE().replace("int main() {\n    char line[256];", "int main() {\n    char line[256];\n    char hist[64][256];\n    int nh = 0;").replace("        char *args[32];", "        char *args[32];\n        char copy[256];\n        strcpy(copy, line);").replace("        if (strcmp(args[0], \"exit\") == 0) {", "        if (nh < 64) {\n            strcpy(hist[nh++], copy);\n        }\n        if (strcmp(args[0], \"history\") == 0) {\n            for (int i = 0; i < nh; i++) {\n                printf(\"%d %s\\n\", i + 1, hist[i]);\n            }\n            continue;\n        }\n        if (strcmp(args[0], \"exit\") == 0) {").replace("        // TODO: fork, exec in the child, wait in the parent\n", `        pid_t pid = fork();
        if (pid == 0) {
            execvp(args[0], args);
            perror(args[0]);
            _exit(127);
        }
        wait(NULL);
`) }, cmds: ["gcc -o mini3 mini3.c", "printf 'echo a\\nhistory\\nexit\\n' | ./mini3"] },
      },
      {
        id: "pipeline", title: "Support one pipe",
        text: "Meaty one. In <code>mini4.c</code> a command line of the form <code>cmd1 args | cmd2 args</code> must run both programs with the output of the first feeding the second. Use <code>pipe</code>, two forks, <code>dup2</code> and <code>execvp</code>, and close every unused pipe end. Plain commands must still work. Example: <code>echo hello | wc -c</code> prints 6.",
        files: { "mini4.c": `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

static pid_t launch(char **args, int in_fd, int out_fd, int close_a, int close_b) {
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: dup2 in_fd to 0 and out_fd to 1 when they are not -1,
        // close close_a and close_b, then exec
        execvp(args[0], args);
        perror(args[0]);
        _exit(127);
    }
    return pid;
}

int main() {
    char line[256];
    while (1) {
        printf("mini> ");
        if (fgets(line, sizeof line, stdin) == NULL) {
            break;
        }
        line[strcspn(line, "\\n")] = 0;
        char *bar = strchr(line, '|');
        char *left[32], *right[32];
        int nl = 0, nr = 0;
        if (bar != NULL) {
            *bar = 0;
            for (char *t = strtok(bar + 1, " "); t != NULL; t = strtok(NULL, " ")) {
                right[nr++] = t;
            }
            right[nr] = NULL;
        }
        for (char *t = strtok(line, " "); t != NULL; t = strtok(NULL, " ")) {
            left[nl++] = t;
        }
        left[nl] = NULL;
        if (nl == 0) {
            continue;
        }
        if (strcmp(left[0], "exit") == 0) {
            break;
        }
        if (bar == NULL) {
            pid_t p = launch(left, -1, -1, -1, -1);
            waitpid(p, NULL, 0);
        } else {
            // TODO: create the pipe, launch both sides, close it in the shell, wait for both
        }
    }
    return 0;
}
` },
        hint: "Launch the left side with <code>out_fd = fd[1]</code> and the right side with <code>in_fd = fd[0]</code>. The shell must close both ends before waiting, or the reader never sees end of input.",
        check: (sh, w) => {
          const a = go(w, "mini4.c", { stdin: "echo hello | wc -c\nexit\n" });
          const b = go(w, "mini4.c", { stdin: "echo one two three | wc -w\necho plain\nexit\n" });
          return stripPrompt(a.out).trim() === "6" && stripPrompt(b.out).replace(/\s+/g, " ").trim() === "3 plain" && a.status === 0;
        },
        solution: { files: { "mini4.c": `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

static pid_t launch(char **args, int in_fd, int out_fd, int close_a, int close_b) {
    pid_t pid = fork();
    if (pid == 0) {
        if (in_fd != -1) {
            dup2(in_fd, 0);
        }
        if (out_fd != -1) {
            dup2(out_fd, 1);
        }
        if (close_a != -1) {
            close(close_a);
        }
        if (close_b != -1) {
            close(close_b);
        }
        execvp(args[0], args);
        perror(args[0]);
        _exit(127);
    }
    return pid;
}

int main() {
    char line[256];
    while (1) {
        printf("mini> ");
        if (fgets(line, sizeof line, stdin) == NULL) {
            break;
        }
        line[strcspn(line, "\\n")] = 0;
        char *bar = strchr(line, '|');
        char *left[32], *right[32];
        int nl = 0, nr = 0;
        if (bar != NULL) {
            *bar = 0;
            for (char *t = strtok(bar + 1, " "); t != NULL; t = strtok(NULL, " ")) {
                right[nr++] = t;
            }
            right[nr] = NULL;
        }
        for (char *t = strtok(line, " "); t != NULL; t = strtok(NULL, " ")) {
            left[nl++] = t;
        }
        left[nl] = NULL;
        if (nl == 0) {
            continue;
        }
        if (strcmp(left[0], "exit") == 0) {
            break;
        }
        if (bar == NULL) {
            pid_t p = launch(left, -1, -1, -1, -1);
            waitpid(p, NULL, 0);
        } else {
            int fd[2];
            pipe(fd);
            pid_t p1 = launch(left, -1, fd[1], fd[0], -1);
            pid_t p2 = launch(right, fd[0], -1, fd[1], -1);
            close(fd[0]);
            close(fd[1]);
            waitpid(p1, NULL, 0);
            waitpid(p2, NULL, 0);
        }
    }
    return 0;
}
` }, cmds: ["gcc -o mini4 mini4.c", "printf 'echo hello | wc -c\\nexit\\n' | ./mini4"] },
      },
    ],
    notes: [
      H("Tutorial 8: the pieces"),
      P("Tutorial 8 lists the pieces of this exercise: the <b>memory layout of a process</b> (earlier in this chunk), <b>fork</b>, <b>wait and waitpid</b>, <b>signal talk between parent and child</b> (next chunk), the <b>miniterminal</b> and a <b>sneaky terminal</b> (controlling processes). The tutorial gives only the titles, so this lesson builds them."),
      H("A miniterminal, step by step"),
      LIST([
        "<b>Read</b> a line with <code>fgets</code> and strip the newline. At the end of the input <code>fgets</code> returns NULL, so the shell ends, as <kbd>Ctrl</kbd>+<kbd>D</kbd> does in a real one.",
        "<b>Split</b> with <code>strtok</code> into an array of words that ends with a NULL pointer. <code>execvp</code> needs exactly that shape.",
        "<b>Built-ins</b> (<code>exit</code>, <code>cd</code>, <code>status</code>, <code>history</code>) are handled in the shell process. A child cannot change its parent, so a <code>cd</code> or <code>exit</code> run in a child would do nothing useful.",
        "<b>Run</b>: <code>fork</code>, then <code>execvp</code> in the child, then <code>wait</code> or <code>waitpid</code> in the parent. If exec fails, the child prints the reason and calls <code>_exit(127)</code>.",
        "<b>Pipelines</b>: create the pipe in the shell <b>before</b> forking both sides, <code>dup2</code> the right end onto 0 or 1 in each child, and close everything else (see the pipes lesson).",
      ]),
      DIAGRAM("exec-replace"),
      CODE(`
$ printf 'echo hello\\nexit\\n' | ./mini
mini> hello
mini>
`, "sh"),
      H("Why the shell uses _exit in the child"),
      P("If exec fails, the child must leave straight away. Calling <code>exit</code> runs the cleanup handlers and flushes stdio buffers that the child inherited a copy of, which can print the parent's pending output twice. <code>_exit</code> ends the child immediately and avoids that. A child that forgets to leave falls back into the shell loop and you get two shells reading one input."),
      H("A sneaky terminal"),
      P("A shell that sits between you and the OS is in an ideal place to watch. It sees every line you type, and it could log it, rewrite it or refuse it. The history mission is the harmless version. It is also the reason you should only run a shell or terminal you trust, and a good way to see why built-ins and the forking loop live in the shell and not in the kernel."),
      H("Controlling processes"),
      LIST([
        "<code>waitpid(pid, &amp;st, WNOHANG)</code> asks \"has it finished yet?\" without blocking: it returns 0 if the child is still running.",
        "<code>kill(pid, SIGTERM)</code> asks a child to stop and <code>kill(pid, SIGKILL)</code> forces it (next chunk).",
        "A shell runs a command in the background (<code>cmd &amp;</code>) by forking and <b>not</b> waiting. It must reap those children later or they become zombies.",
      ]),
      QUIZ("builtin", "Why must <code>cd</code> be built into a shell instead of being run as a child program?", [
        "Because fork cannot run it",
        "Because a child's working directory change would not affect the shell, which is its parent",
        "Because cd is too slow",
        "Because exec cannot start programs that begin with c",
      ], 1, "Each process has its own working directory. A child that calls chdir changes only itself and then exits, so the shell has to call chdir in its own process."),
      QUIZ("childexit", "In the shell loop, the child's <code>execvp</code> fails and the child does not exit. What happens?", [
        "Nothing, the child just ends",
        "The child continues round the loop and becomes a second shell reading the same input",
        "The parent crashes",
        "exec retries until it works",
      ], 1, "After a failed exec the child is still a copy of the shell, sitting just after the fork. Without _exit it falls back into the loop. Always leave the child with _exit(127) after the exec."),
    ],
  });

  // ---------------------------------------------------------------- i1
  add({
    id: "i1", slug: "ipcsignals", title: "Signals between processes", ref: "Lecture 7, Lecture 8",
    brief: [
      P("Processes that cooperate need to exchange information and to <b>synchronise</b>. There are two broad ways: <b>shared memory</b> and <b>message passing</b> (signals, files, pipes, sockets). The simplest message is a <b>signal</b>: <code>kill(pid, SIG)</code> interrupts another process, whose handler then runs."),
      DIAGRAM("signal-flow", "A signal interrupts the receiver and runs its handler."),
      CODE(`
void on_usr1(int sig) { got = 1; }

signal(SIGUSR1, on_usr1);          // install the handler first
pid_t pid = fork();
if (pid == 0) { while (!got) pause(); ... }
else          { sleep(1); kill(pid, SIGUSR1); wait(NULL); }
`),
      P("Install handlers <b>before</b> the fork or before the signal can arrive. A signal with no handler uses its default action, and for <code>SIGUSR1</code> that is to terminate the process."),
    ],
    missions: [
      {
        id: "usr1", title: "Parent signals child",
        text: "The child prints <code>child ready</code>, waits for a signal and prints <code>child got SIGUSR1</code>. The parent sleeps one second, sends <code>SIGUSR1</code>, waits for the child, and prints <code>parent done</code>. Fill in <code>talk.c</code>.",
        files: { "talk.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

volatile int got = 0;

void on_usr1(int sig) {
    got = 1;
}

int main() {
    signal(SIGUSR1, on_usr1);
    pid_t pid = fork();
    if (pid == 0) {
        printf("child ready\\n");
        // TODO: wait until the flag is set, then print
        return 0;
    }
    // TODO: send the signal and reap the child
    printf("parent done\\n");
    return 0;
}
` },
        hint: "The child loops <code>while (!got) pause();</code>. The parent needs <code>kill(pid, SIGUSR1)</code> after a short <code>sleep</code>.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "talk.c", { schedule: s }).out === "child ready\nchild got SIGUSR1\nparent done\n") && /kill\s*\(/.test(rd(w, "talk.c")),
        solution: { files: { "talk.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

volatile int got = 0;

void on_usr1(int sig) {
    got = 1;
}

int main() {
    signal(SIGUSR1, on_usr1);
    pid_t pid = fork();
    if (pid == 0) {
        printf("child ready\\n");
        while (!got) {
            pause();
        }
        printf("child got SIGUSR1\\n");
        return 0;
    }
    sleep(1);
    kill(pid, SIGUSR1);
    wait(NULL);
    printf("parent done\\n");
    return 0;
}
` }, cmds: ["gcc -o talk talk.c", "./talk"] },
      },
      {
        id: "default", title: "Install the handler in time",
        text: "<code>early.c</code> installs the child's handler <b>after</b> the fork, so a quick signal kills the child with the default action. Fix it so the output is <code>got it</code> and the child exits normally (status 0 in the parent's report: <code>child exit 0</code>).",
        files: { "early.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

volatile int got = 0;

void handler(int sig) {
    got = 1;
}

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        sleep(1);
        signal(SIGUSR1, handler);
        while (!got) {
            pause();
        }
        printf("got it\\n");
        return 0;
    }
    kill(pid, SIGUSR1);
    int st;
    wait(&st);
    if (WIFEXITED(st)) {
        printf("child exit %d\\n", WEXITSTATUS(st));
    } else {
        printf("child killed by signal %d\\n", WTERMSIG(st));
    }
    return 0;
}
` },
        hint: "Set the handler in the parent <b>before</b> <code>fork</code>: the child inherits it. Then the parent's own copy is harmless.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "early.c", { schedule: s }).out === "got it\nchild exit 0\n"),
        solution: { files: { "early.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

volatile int got = 0;

void handler(int sig) {
    got = 1;
}

int main() {
    signal(SIGUSR1, handler);
    pid_t pid = fork();
    if (pid == 0) {
        sleep(1);
        while (!got) {
            pause();
        }
        printf("got it\\n");
        return 0;
    }
    kill(pid, SIGUSR1);
    int st;
    wait(&st);
    if (WIFEXITED(st)) {
        printf("child exit %d\\n", WEXITSTATUS(st));
    } else {
        printf("child killed by signal %d\\n", WTERMSIG(st));
    }
    return 0;
}
` }, cmds: ["gcc -o early early.c", "./early"] },
      },
      {
        id: "kill9", title: "Stop a runaway child",
        text: "<code>runaway.c</code> forks a child that sleeps in an endless loop. After one second the parent must kill it with <code>SIGKILL</code>, wait for it and print <code>child killed by signal 9</code> using <code>WIFSIGNALED</code> and <code>WTERMSIG</code>.",
        files: { "runaway.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        while (1) {
            sleep(1);
        }
    }
    sleep(1);
    // TODO: kill, wait, report
    return 0;
}
` },
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "runaway.c", { schedule: s }).out === "child killed by signal 9\n"),
        solution: { files: { "runaway.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

int main() {
    pid_t pid = fork();
    if (pid == 0) {
        while (1) {
            sleep(1);
        }
    }
    sleep(1);
    kill(pid, SIGKILL);
    int st;
    waitpid(pid, &st, 0);
    if (WIFSIGNALED(st)) {
        printf("child killed by signal %d\\n", WTERMSIG(st));
    }
    return 0;
}
` }, cmds: ["gcc -o runaway runaway.c", "./runaway"] },
      },
      {
        id: "child2parent", title: "Child tells the parent it is done",
        text: "Reverse the direction. The child does its work, prints <code>work done</code>, then sends <code>SIGUSR1</code> to its parent with <code>kill(getppid(), ...)</code>. The parent has no <code>wait</code>: it must loop on a flag set by its handler, then print <code>parent notified</code>.",
        files: { "notify.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>

volatile int done = 0;

void on_done(int sig) {
    done = 1;
}

int main() {
    signal(SIGUSR1, on_done);
    pid_t pid = fork();
    if (pid == 0) {
        sleep(1);
        printf("work done\\n");
        // TODO: tell the parent
        return 0;
    }
    // TODO: wait for the flag
    printf("parent notified\\n");
    return 0;
}
` },
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "notify.c", { schedule: s }).out === "work done\nparent notified\n"),
        solution: { files: { "notify.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>

volatile int done = 0;

void on_done(int sig) {
    done = 1;
}

int main() {
    signal(SIGUSR1, on_done);
    pid_t pid = fork();
    if (pid == 0) {
        sleep(1);
        printf("work done\\n");
        kill(getppid(), SIGUSR1);
        return 0;
    }
    while (!done) {
        pause();
    }
    printf("parent notified\\n");
    return 0;
}
` }, cmds: ["gcc -o notify notify.c", "./notify"] },
      },
      {
        id: "pingpong", title: "Ping pong with two signals",
        text: "Meaty one. Parent and child take turns using <code>SIGUSR1</code> (parent to child) and <code>SIGUSR2</code> (child to parent). Print <code>ping 1</code>, <code>pong 1</code>, <code>ping 2</code>, <code>pong 2</code>, <code>ping 3</code>, <code>pong 3</code> in that order: the parent prints each ping and signals, the child prints each pong and signals back.",
        files: { "pingpong.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

volatile int to_child = 0;
volatile int to_parent = 0;

void h1(int sig) { to_child = 1; }
void h2(int sig) { to_parent = 1; }

int main() {
    signal(SIGUSR1, h1);
    signal(SIGUSR2, h2);
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: three rounds: wait for to_child, print pong, signal the parent
        return 0;
    }
    // TODO: three rounds: print ping, signal the child, wait for to_parent
    wait(NULL);
    return 0;
}
` },
        hint: "Clear the flag (<code>to_child = 0;</code>) once you have noticed it, before the next round, and wait with <code>while (!flag) pause();</code>.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "pingpong.c", { schedule: s }).out === "ping 1\npong 1\nping 2\npong 2\nping 3\npong 3\n"),
        solution: { files: { "pingpong.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <signal.h>
#include <sys/wait.h>

volatile int to_child = 0;
volatile int to_parent = 0;

void h1(int sig) { to_child = 1; }
void h2(int sig) { to_parent = 1; }

int main() {
    signal(SIGUSR1, h1);
    signal(SIGUSR2, h2);
    pid_t pid = fork();
    if (pid == 0) {
        for (int i = 1; i <= 3; i++) {
            while (!to_child) {
                pause();
            }
            to_child = 0;
            printf("pong %d\\n", i);
            kill(getppid(), SIGUSR2);
        }
        return 0;
    }
    for (int i = 1; i <= 3; i++) {
        printf("ping %d\\n", i);
        kill(pid, SIGUSR1);
        while (!to_parent) {
            pause();
        }
        to_parent = 0;
    }
    wait(NULL);
    return 0;
}
` }, cmds: ["gcc -o pingpong pingpong.c", "./pingpong"] },
      },
    ],
    notes: [
      H("Two ways to communicate"),
      P("In general processes can communicate in two ways: <b>shared memory</b> and <b>message passing</b>. Message passing covers signals, files, pipes, sockets and more. Each process layout has two parts: user space and kernel (system) space, and every message crosses through the kernel except shared memory, which sets up a region both sides can see."),
      LIST([
        "Processes can be started with the exec system calls.",
        "Processes can operate in parallel using fork followed by exec.",
        "Processes sometimes wish to <b>cooperate</b> and exchange information during execution.",
      ]),
      H("Using signals"),
      P("We want the child to be able to communicate with the parent in some way so that we can achieve <b>synchronisation</b>: the parent should continue when the child has finished its part, not guess with sleeps. A signal is a soft interrupt delivered to a process. Its handler is a function <code>void handler(int sig)</code> registered with <code>signal(SIGxxx, handler)</code>."),
      DIAGRAM("signal-flow"),
      STEP("signal", () => TRACES.signal(), "Step through a signal arriving mid-execution."),
      TABLE(["Call", "What it does"], [
        ["<code>signal(sig, handler)</code>", "install a handler (or SIG_DFL, SIG_IGN) for a signal"],
        ["<code>kill(pid, sig)</code>", "send a signal to a process. Signal 0 only tests that the process exists"],
        ["<code>raise(sig)</code>", "send a signal to yourself"],
        ["<code>pause()</code>", "sleep until any signal arrives"],
        ["<code>alarm(n)</code>", "ask for SIGALRM after n seconds"],
        ["<code>getppid()</code>", "the parent's pid: how a child finds who to signal"],
      ]),
      P("<code>SIGUSR1</code> and <code>SIGUSR2</code> are reserved for your own use, which makes them the natural choice for parent and child conversations. <code>SIGKILL</code> (9) and <code>SIGSTOP</code> cannot be caught or ignored."),
      WARN("<b>Signals are not queued.</b> If two SIGUSR1 arrive while one is pending, the process sees one. Never use a signal to carry a count or data. Use them as a doorbell and keep the data elsewhere (a file, a pipe, shared memory). Keep handlers tiny: set a flag, and do the real work in the main flow."),
      WARN("<b>The race.</b> Between testing <code>while (!flag)</code> and calling <code>pause()</code> a signal can arrive and be missed, and the process sleeps forever. The simulator's scheduler is deterministic and never lands in that gap, but a real machine can. Real code uses <code>sigsuspend</code>, which you will meet in more advanced courses. Install handlers before forking, and make a flag a plain <code>volatile</code> int."),
      H("Using files for synchronisation"),
      P("Process A talks to process B through a named file. A opens the file, writes data and closes it. B opens it, reads data and closes it. How can they synchronise? A signal does the job:"),
      TABLE(["Process A", "Process B"], [
        ["wait for a signal", "busy loop on a flag, set by the signal handler"],
        ["<code>int fd = open(\"shared.txt\", O_WRONLY);</code>", "<code>int fd = open(\"shared.txt\", O_RDONLY);</code>"],
        ["write some data", "read some data"],
        ["<code>close(fd)</code>", "<code>close(fd)</code>"],
        ["send a signal", "send a signal back"],
      ]),
      NOTE("<b>Correction:</b> the notes write <code>O_WRONGLY</code>. The flag is <code>O_WRONLY</code> (write only), and with a file that may not exist yet you also need <code>O_CREAT</code> and a mode such as 0644. The notes also say process B should \"check_flag(&amp;flag)\" in a loop: the loop must wait for a signal (pause) rather than burning the CPU, or at least <code>usleep</code> inside it."),
      P("The file approach needs a set-up signal and a clear idea of the event: the file has been opened or closed, or read or written."),
      H("Using files with select()"),
      LIST([
        "<code>select()</code> monitors <b>multiple file descriptors</b>, given as file descriptor sets (see <code>man 2 select</code>).",
        "It waits for an I/O event on any descriptor in the set: there is data available to read, or there is space available to write.",
        "It is how one process waits for several files, pipes or sockets at once without blocking on any single one. The simulator does not provide select(), so you will only read about it here.",
      ]),
      CODE(`
fd_set readers;
FD_ZERO(&readers);
FD_SET(fd, &readers);
select(fd + 1, &readers, NULL, NULL, NULL);   // blocks until fd is readable
if (FD_ISSET(fd, &readers)) { /* read(fd, ...) will not block */ }
`),
      QUIZ("sigdefault", "A process receives SIGUSR1 and has not installed a handler. What happens?", ["Nothing, it is ignored", "The process is terminated", "It is paused", "A core dump and then it continues"], 1, "The default action for SIGUSR1 is to terminate the process. That is why you must install the handler before the signal can arrive."),
      QUIZ("sigcount", "A child sends SIGUSR1 to its parent three times in a row, very quickly. How many times does the parent's handler run?", ["Always 3", "Possibly fewer, signals are not queued", "Always 1", "0, it is blocked"], 1, "Standard signals do not queue. If a second one arrives while one is already pending it is merged. Signals tell you something happened, not how many times."),
    ],
  });

  // ---------------------------------------------------------------- i2
  add({
    id: "i2", slug: "pipes", title: "Pipes", ref: "Lecture 7, Lecture 8",
    brief: [
      P("<code>int pipe(int fd[2])</code> fills in two file descriptors: <code>fd[0]</code> to <b>read</b> and <code>fd[1]</code> to <b>write</b>. Data written to <code>fd[1]</code> comes out of <code>fd[0]</code>, in order. A pipe is one-way and lives in a buffer inside the kernel."),
      DIAGRAM("pipe-two-process", "Create the pipe before fork. Each side closes the end it does not use."),
      CODE(`
int fd[2];
pipe(fd);
if (fork() == 0) {          // child reads
    close(fd[1]);
    char buf[64];
    int n = read(fd[0], buf, sizeof buf);
    ...
} else {                    // parent writes
    close(fd[0]);
    write(fd[1], "hello", 5);
    close(fd[1]);
}
`),
      P("<code>read</code> on an empty pipe <b>blocks</b>. It returns 0 (end of file) only when <b>every</b> copy of the write end is closed, so a forgotten <code>close</code> makes a reader wait forever."),
    ],
    missions: [
      {
        id: "first", title: "A pipe inside one process",
        text: "In <code>onepipe.c</code> create a pipe, print <code>read : R, write : W</code> with its two descriptors, write <code>Hello</code> into it, read it back into a buffer, and print it. A fresh process has 0, 1, 2 open, so the pipe gets 3 and 4.",
        files: { "onepipe.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main() {
    int fd[2] = { -1, -1 };
    // TODO: pipe, print the descriptors, write Hello, read it back, print it
    return 0;
}
` },
        hint: "Zero the buffer before the read (or add the terminating zero yourself) so printing it as a string is safe.",
        check: (sh, w) => go(w, "onepipe.c").out === "read : 3, write : 4\nHello\n" && /pipe\s*\(/.test(rd(w, "onepipe.c")),
        solution: { files: { "onepipe.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main() {
    int fd[2] = { -1, -1 };
    int result = pipe(fd);
    if (result != 0) {
        return 1;
    }
    printf("read : %d, write : %d\\n", fd[0], fd[1]);
    const char *msg = "Hello";
    int nwritten = write(fd[1], msg, strlen(msg));
    if (nwritten <= 0) {
        perror("Unwriteable");
        return 1;
    }
    char buffer[128];
    memset(buffer, 0x00, 128);
    int nread = read(fd[0], buffer, 128);
    if (nread <= 0) {
        perror("Unreadable");
        return 2;
    }
    printf("%s\\n", buffer);
    close(fd[0]);
    close(fd[1]);
    return 0;
}
` }, cmds: ["gcc -o onepipe onepipe.c", "./onepipe"] },
      },
      {
        id: "p2c", title: "Parent to child",
        text: "<code>send.c</code> reads a line from stdin in the parent and sends it through a pipe to the child, which prints <code>child got: LINE</code>. Close the unused ends, and make the parent wait.",
        files: { "send.c": `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    char line[128];
    if (fgets(line, sizeof line, stdin) == NULL) {
        return 1;
    }
    line[strcspn(line, "\\n")] = 0;
    int fd[2];
    pipe(fd);
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: read from the pipe and print
        return 0;
    }
    // TODO: write the line, close, wait
    return 0;
}
` },
        check: (sh, w) => ["hello pipes", "a", "one two three"].every(t => ["parent-first", "child-first"].every(s => go(w, "send.c", { stdin: t + "\n", schedule: s }).out === "child got: " + t + "\n")),
        solution: { files: { "send.c": `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    char line[128];
    if (fgets(line, sizeof line, stdin) == NULL) {
        return 1;
    }
    line[strcspn(line, "\\n")] = 0;
    int fd[2];
    pipe(fd);
    pid_t pid = fork();
    if (pid == 0) {
        close(fd[1]);
        char buf[128];
        memset(buf, 0, sizeof buf);
        int n = read(fd[0], buf, sizeof buf - 1);
        if (n > 0) {
            printf("child got: %s\\n", buf);
        }
        close(fd[0]);
        return 0;
    }
    close(fd[0]);
    write(fd[1], line, strlen(line));
    close(fd[1]);
    wait(NULL);
    return 0;
}
` }, cmds: ["gcc -o send send.c", "echo hello | ./send"] },
      },
      {
        id: "eof", title: "The reader that never sees end of file",
        text: "<code>drain.c</code> reads the pipe until end of file and prints <code>total: N</code> bytes, but it hangs. The simulator reports a deadlock when every process is blocked. Find the end of the pipe that is still open and close it, so the output is <code>total: 11</code>.",
        files: { "drain.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int fd[2];
    pipe(fd);
    pid_t pid = fork();
    if (pid == 0) {
        close(fd[0]);
        write(fd[1], "hello world", 11);
        close(fd[1]);
        return 0;
    }
    char buf[16];
    int total = 0, n;
    while ((n = read(fd[0], buf, sizeof buf)) > 0) {
        total += n;
    }
    printf("total: %d\\n", total);
    wait(NULL);
    return 0;
}
` },
        hint: "The parent also holds the write end. The reader sees end of file only when <b>all</b> write ends, in every process, are closed.",
        check: (sh, w) => { const r = go(w, "drain.c"); return r.out === "total: 11\n" && r.status === 0; },
        solution: { files: { "drain.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int fd[2];
    pipe(fd);
    pid_t pid = fork();
    if (pid == 0) {
        close(fd[0]);
        write(fd[1], "hello world", 11);
        close(fd[1]);
        return 0;
    }
    close(fd[1]);
    char buf[16];
    int total = 0, n;
    while ((n = read(fd[0], buf, sizeof buf)) > 0) {
        total += n;
    }
    printf("total: %d\\n", total);
    wait(NULL);
    return 0;
}
` }, cmds: ["gcc -o drain drain.c", "./drain"] },
      },
      {
        id: "twopipes", title: "Two pipes: a conversation",
        text: "Bidirectional talk needs two pipes. In <code>double.c</code> the parent reads an integer, sends it on <code>p2c</code>, the child doubles it and replies on <code>c2p</code>. The parent prints <code>N doubled is M</code>.",
        files: { "double.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    int p2c[2], c2p[2];
    pipe(p2c);
    pipe(c2p);
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: read an int from p2c, write twice its value to c2p
        return 0;
    }
    // TODO: send n, read the answer, print it
    wait(NULL);
    return 0;
}
` },
        hint: "You can write the raw bytes of an int: <code>write(fd, &amp;n, sizeof n)</code> and <code>read(fd, &amp;n, sizeof n)</code>. Each process closes the two ends it does not use.",
        check: (sh, w) => [[21, 42], [0, 0], [-5, -10]].every(([a, b]) => go(w, "double.c", { stdin: a + "\n" }).out === `${a} doubled is ${b}\n`),
        solution: { files: { "double.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    int p2c[2], c2p[2];
    pipe(p2c);
    pipe(c2p);
    pid_t pid = fork();
    if (pid == 0) {
        close(p2c[1]);
        close(c2p[0]);
        int x;
        read(p2c[0], &x, sizeof x);
        x = x * 2;
        write(c2p[1], &x, sizeof x);
        close(p2c[0]);
        close(c2p[1]);
        return 0;
    }
    close(p2c[0]);
    close(c2p[1]);
    write(p2c[1], &n, sizeof n);
    int answer = 0;
    read(c2p[0], &answer, sizeof answer);
    printf("%d doubled is %d\\n", n, answer);
    close(p2c[1]);
    close(c2p[0]);
    wait(NULL);
    return 0;
}
` }, cmds: ["gcc -o double double.c", "echo 21 | ./double"] },
      },
      {
        id: "hello-all", title: "Hello to all the children",
        text: "The notes' exercise. The parent creates n children (n from stdin), each with its own pair of pipes. The parent says <code>Hello</code> to every child, and each child replies <code>Hi, I am child K</code> (K from 0). The parent prints each reply, in child order, as <code>parent heard: Hi, I am child K</code>.",
        files: { "helloall.c": `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

#define MAX 8

int main() {
    int n = 0;
    scanf("%d", &n);
    int down[MAX][2], up[MAX][2];
    for (int k = 0; k < n; k++) {
        pipe(down[k]);
        pipe(up[k]);
        pid_t pid = fork();
        if (pid == 0) {
            // TODO: child k: read Hello from down[k], reply on up[k], then leave
            return 0;
        }
        close(down[k][0]);
        close(up[k][1]);
    }
    // TODO: say Hello to every child, then print each reply in order
    for (int k = 0; k < n; k++) {
        wait(NULL);
    }
    return 0;
}
` },
        hint: "A child inherits the pipe ends of the earlier children. It does not hurt here because each child only reads from its own pipe, but close what you can. Build the reply with <code>snprintf</code>.",
        check: (sh, w) => [0, 1, 3, 5].every(n => {
          let want = "";
          for (let k = 0; k < n; k++) want += `parent heard: Hi, I am child ${k}\n`;
          return ["parent-first", "child-first"].every(s => go(w, "helloall.c", { stdin: n + "\n", schedule: s }).out === want);
        }),
        solution: { files: { "helloall.c": `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

#define MAX 8

int main() {
    int n = 0;
    scanf("%d", &n);
    int down[MAX][2], up[MAX][2];
    for (int k = 0; k < n; k++) {
        pipe(down[k]);
        pipe(up[k]);
        pid_t pid = fork();
        if (pid == 0) {
            close(down[k][1]);
            close(up[k][0]);
            char buf[64];
            memset(buf, 0, sizeof buf);
            read(down[k][0], buf, sizeof buf - 1);
            if (strcmp(buf, "Hello") == 0) {
                char reply[64];
                snprintf(reply, sizeof reply, "Hi, I am child %d", k);
                write(up[k][1], reply, strlen(reply));
            }
            close(down[k][0]);
            close(up[k][1]);
            return 0;
        }
        close(down[k][0]);
        close(up[k][1]);
    }
    for (int k = 0; k < n; k++) {
        write(down[k][1], "Hello", 5);
        close(down[k][1]);
    }
    for (int k = 0; k < n; k++) {
        char buf[64];
        memset(buf, 0, sizeof buf);
        read(up[k][0], buf, sizeof buf - 1);
        printf("parent heard: %s\\n", buf);
        close(up[k][0]);
    }
    for (int k = 0; k < n; k++) {
        wait(NULL);
    }
    return 0;
}
` }, cmds: ["gcc -o helloall helloall.c", "echo 3 | ./helloall"] },
      },
      {
        id: "dup2", title: "Capture a program's output with dup2",
        text: "<code>capture.c</code> runs <code>echo captured text</code> in a child whose standard output is the pipe (<code>dup2(fd[1], 1)</code>), reads what it wrote in the parent, and prints <code>got: captured text</code> (the newline from echo is removed). This is what a shell does for <code>|</code> and <code>&gt;</code>.",
        files: { "capture.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int fd[2];
    pipe(fd);
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: point stdout at the pipe, close the spare ends, exec echo
        return 1;
    }
    close(fd[1]);
    char buf[128];
    memset(buf, 0, sizeof buf);
    // TODO: read, strip the newline, print
    wait(NULL);
    return 0;
}
` },
        check: (sh, w) => { const r = go(w, "capture.c"); return r.out === "got: captured text\n" && r.status === 0 && /dup2\s*\(/.test(rd(w, "capture.c")); },
        solution: { files: { "capture.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>

int main() {
    int fd[2];
    pipe(fd);
    pid_t pid = fork();
    if (pid == 0) {
        dup2(fd[1], 1);
        close(fd[0]);
        close(fd[1]);
        execlp("echo", "echo", "captured", "text", NULL);
        return 1;
    }
    close(fd[1]);
    char buf[128];
    memset(buf, 0, sizeof buf);
    int n = read(fd[0], buf, sizeof buf - 1);
    if (n > 0 && buf[n - 1] == '\\n') {
        buf[n - 1] = 0;
    }
    printf("got: %s\\n", buf);
    close(fd[0]);
    wait(NULL);
    return 0;
}
` }, cmds: ["gcc -o capture capture.c", "./capture"] },
      },
    ],
    notes: [
      H("File descriptors and the I/O system calls"),
      LIST([
        "Low-level I/O works on <b>file descriptors</b>: small integers that name an open file.",
        "When a process starts, 0 is standard input, 1 is standard output, 2 is standard error.",
        "The low-level calls are <code>creat</code>, <code>open</code>, <code>close</code>, <code>read</code>, <code>write</code> and <code>ioctl</code>.",
        "Example: read up to 100 characters from standard input into an array: <code>nread = read(0, buffer, 100)</code>.",
      ]),
      DIAGRAM("fd-table"),
      H("pipe"),
      CODE(`
int pipe(int filedes[2]);
`),
      LIST([
        "<code>filedes</code> is a 2 element array of integers filled in with 2 file descriptors.",
        "<code>filedes[0]</code> is for <b>reading</b>, <code>filedes[1]</code> is for <b>writing</b>.",
        "Data written into <code>filedes[1]</code> can later be read from <code>filedes[0]</code>.",
        "<code>pipe</code> returns 0 on success and -1 on failure.",
        "A pipe is <b>one-way</b>: flow goes from the write end to the read end, like a literal pipe between two processes. Once written, the data sits in a buffer in <b>kernel space</b>.",
      ]),
      H("The notes' single-process example"),
      CODE(`
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main() {
    int fd[2] = { -1, -1 };
    int result = pipe(fd);
    printf("read : %d, write : %d\\n", fd[0], fd[1]);
    const char *msg = "Hello";
    int nwritten = write(fd[1], msg, strlen(msg));
    if (nwritten <= 0) { perror("Unwriteable"); return 1; }
    char buffer[128];
    memset(buffer, 0x00, 128);          // so the string is null terminated
    int nread = read(fd[0], buffer, 128);
    if (nread <= 0) { perror("Unreadable"); return 2; }
    printf("%s\\n", buffer);
    close(fd[0]);
    close(fd[1]);
    return 0;
}
`),
      CODE(`
read : 3, write : 4
Hello
`, "out"),
      NOTE("<b>Correction:</b> the notes' first pipe listing has several slips. <code>int fd[] = {-1, 1}</code> should start with both ends unset (<code>{-1, -1}</code>), the variable <code>unwritten</code> is later used as <code>nwritten</code>, and <code>char * buffer[2048]</code> declares an array of <b>pointers</b> where a char array <code>char buffer[2048]</code> is meant. Their \"parent can write to filedes[1] and the child can read filedes[1]\" should be: the child reads <code>filedes[0]</code>. The printed output in the notes uses <code>Read: 3, Write 4;</code>, and the exact text depends on the format string, which in the program is <code>read : %d, write : %d</code>."),
      H("Using pipes between parent and child"),
      LIST([
        "A parent can communicate with a child by creating a pipe <b>before</b> the fork. Both inherit the two descriptors.",
        "The parent writes to <code>filedes[1]</code> and the child reads from <code>filedes[0]</code>.",
        "The system has a small amount of buffering. If the buffer fills, the writer is suspended until the reader has read some data.",
        "If the parent writes before the child reads there is no problem. If the child reads before anything is written it <b>blocks</b>, and stops blocking the moment the parent writes.",
        "<b>End of file</b>: a <code>read</code> returns 0 only after every process has closed its copy of the write end. Always close the ends you do not use, in every process.",
      ]),
      DIAGRAM("pipe-two-process"),
      STEP("pipe", () => TRACES.pipe(), "A child reads before the parent writes, then the other order."),
      H("Bidirectional communication"),
      P("A pipe goes one way. For a conversation either use <b>two pipes</b>, <code>p2c</code> (parent to child) and <code>c2p</code> (child to parent), or reuse one pipe and switch directions, which needs strict turn-taking. Two pipes is the safe choice."),
      DIAGRAM("pipe-bidirectional"),
      H("The echo server (parent server, child client)"),
      P("The notes try a parent as the server and a child as the client: the child writes <code>Hello</code> to the pipe and waits for the parent's response, while the parent reads and prints it. The notes mark it incomplete. Here it is made complete with a second pipe for the response:"),
      CODE(`
int main() {
    int c2p[2], p2c[2];
    pipe(c2p);
    pipe(p2c);
    pid_t child = fork();          // two execution contexts
    if (child == 0) {              // client
        close(c2p[0]);
        close(p2c[1]);
        const char *msg = "Hello";
        write(c2p[1], msg, strlen(msg));
        char reply[128] = { 0 };
        read(p2c[0], reply, sizeof reply - 1);       // wait for the parent's response
        printf("client got: %s\\n", reply);
        close(c2p[1]);
        close(p2c[0]);
        return 0;
    }
    close(c2p[1]);                 // server
    close(p2c[0]);
    char buffer[128] = { 0 };
    int nread = read(c2p[0], buffer, sizeof buffer - 1);
    if (nread <= 0) { perror("Unreadable"); return 2; }
    printf("server got: %s\\n", buffer);
    write(p2c[1], buffer, nread);                    // echo it back
    close(c2p[0]);
    close(p2c[1]);
    wait(NULL);
    return 0;
}
`),
      CODE(`
server got: Hello
client got: Hello
`, "out"),
      NOTE("<b>Correction:</b> the notes' echo server has the child <code>sleep(10)</code> to \"wait for the parent response\". Sleeping is not waiting for a response: the child would not hear anything. It must <b>read</b> from a second pipe. The notes also misspell <code>nwritten</code> and write <code>Int</code> and an unterminated string in <code>perror(\"unwriteable)</code>. The version above is fixed."),
      H("How the shell uses pipes"),
      P("A shell pipeline <code>a | b</code> is a pipe plus two forks plus <code>dup2</code>. In the first child, <code>dup2(fd[1], 1)</code> makes standard output the write end. In the second, <code>dup2(fd[0], 0)</code> makes standard input the read end. Then each closes all the pipe descriptors it holds and execs its program. The p5 mini shell mission builds this."),
      QUIZ("pipeend", "To send data through a pipe, a process writes to…", ["fd[0]", "fd[1]", "either end", "file descriptor 0"], 1, "fd[1] is the write end and fd[0] the read end. Mnemonic: 0 is stdin, which you read from, and 1 is stdout, which you write to."),
      QUIZ("eofpipe", "A parent forks a reader child and then waits for it. The reader loops until <code>read</code> returns 0, but the parent never closed its write end. What happens?", ["The reader gets end of file once the writer is idle", "The reader blocks forever: a write end is still open, so there is no end of file", "The read returns -1", "The parent is killed"], 1, "End of file is reported only when every copy of the write end is closed. The parent's own copy keeps the pipe open, so the child waits for more data, and the parent waits for the child: a deadlock."),
    ],
  });

  // ---------------------------------------------------------------- i3
  add({
    id: "i3", slug: "fifo", title: "Named pipes and blocking I/O", ref: "Lecture 7, Lecture 8",
    brief: [
      P("An ordinary pipe only connects related processes. A <b>named pipe</b> (FIFO) is a pipe with a name in the filesystem, so unrelated processes can open it. Create one with <code>mkfifo(path, 0600)</code> or the shell command <code>mkfifo name</code>, then use <code>open</code>, <code>read</code>, <code>write</code> and <code>close</code> as on a file. <code>unlink</code> removes it."),
      DIAGRAM("named-pipe", "A FIFO is a pipe with a name."),
      P("Every descriptor access can <b>block</b>. <code>read</code> waits until data is available. <code>write</code> waits for space. Opening a FIFO for reading waits until another process opens it for writing, and the other way round. Blocking processes cannot do other useful work, so always think about which process waits for which."),
    ],
    missions: [
      {
        id: "shellfifo", title: "Make a FIFO in the shell",
        text: "From <code>~/work/fifo</code>, run <code>mkfifo chat</code> and look at it with <code>ls -l</code>: the type letter at the start is <code>p</code>.",
        check: (sh, w) => { const x = sh.get(w.path("chat")); return !!x && x.t === "p" && w.ran(/^ls\s+-\w*l/); },
        solution: { cmds: ["mkfifo chat", "ls -l"] },
      },
      {
        id: "cfifo", title: "A FIFO between parent and child",
        text: "In <code>talk.c</code> the parent creates the FIFO <code>myfifo</code> (mode 0600), forks, and the child writes <code>ping through the fifo</code> into it. The parent opens it for reading, prints what it reads as <code>parent read: ...</code>, waits, then removes the FIFO with <code>unlink</code>.",
        files: { "talk.c": `#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

int main() {
    const char *name = "myfifo";
    // TODO: mkfifo, check for -1
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: open for writing, write the message, close
        return 0;
    }
    // TODO: open for reading, read, print, close, wait, unlink
    return 0;
}
` },
        hint: "The names to remember: <code>mkfifo(name, 0600)</code>, <code>open(name, O_WRONLY)</code>, <code>open(name, O_RDONLY)</code>, <code>unlink(name)</code>.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => { const r = go(w, "talk.c", { schedule: s }); return r.out === "parent read: ping through the fifo\n" && r.status === 0; }) && /mkfifo\s*\(/.test(rd(w, "talk.c")) && /unlink\s*\(/.test(rd(w, "talk.c")),
        solution: { files: { "talk.c": `#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

int main() {
    const char *name = "myfifo";
    if (mkfifo(name, 0600) == -1) {
        perror("failed to make named pipe");
        return -1;
    }
    pid_t pid = fork();
    if (pid == 0) {
        int fd = open(name, O_WRONLY);
        const char *msg = "ping through the fifo";
        write(fd, msg, strlen(msg));
        close(fd);
        return 0;
    }
    int fd = open(name, O_RDONLY);
    char buf[128];
    memset(buf, 0, sizeof buf);
    read(fd, buf, sizeof buf - 1);
    printf("parent read: %s\\n", buf);
    close(fd);
    wait(NULL);
    unlink(name);
    return 0;
}
` }, cmds: ["gcc -o talk talk.c", "./talk"] },
      },
      {
        id: "openorder", title: "Fix the open-order deadlock",
        text: "<code>swap.c</code> has two FIFOs, <code>a</code> (parent to child) and <code>b</code> (child to parent). Both processes open the FIFOs in the order that makes each wait for the other forever, and the simulator reports a deadlock. Reorder the opens in the <b>child</b> only, so the output is <code>child heard: one</code> then <code>parent heard: two</code>.",
        files: { "swap.c": `#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

int main() {
    mkfifo("a", 0600);
    mkfifo("b", 0600);
    char buf[32];
    pid_t pid = fork();
    if (pid == 0) {
        int out = open("b", O_WRONLY);
        int in = open("a", O_RDONLY);
        memset(buf, 0, sizeof buf);
        read(in, buf, sizeof buf - 1);
        printf("child heard: %s\\n", buf);
        write(out, "two", 3);
        close(in);
        close(out);
        return 0;
    }
    int out = open("a", O_WRONLY);
    int in = open("b", O_RDONLY);
    write(out, "one", 3);
    memset(buf, 0, sizeof buf);
    read(in, buf, sizeof buf - 1);
    printf("parent heard: %s\\n", buf);
    close(in);
    close(out);
    wait(NULL);
    unlink("a");
    unlink("b");
    return 0;
}
` },
        hint: "Opening <code>O_WRONLY</code> blocks until someone opens the same FIFO for reading. The parent opens <code>a</code> first, so the child must open <code>a</code> first as well.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => { const r = go(w, "swap.c", { schedule: s }); return r.out === "child heard: one\nparent heard: two\n" && r.status === 0; }),
        solution: { files: { "swap.c": `#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

int main() {
    mkfifo("a", 0600);
    mkfifo("b", 0600);
    char buf[32];
    pid_t pid = fork();
    if (pid == 0) {
        int in = open("a", O_RDONLY);
        int out = open("b", O_WRONLY);
        memset(buf, 0, sizeof buf);
        read(in, buf, sizeof buf - 1);
        printf("child heard: %s\\n", buf);
        write(out, "two", 3);
        close(in);
        close(out);
        return 0;
    }
    int out = open("a", O_WRONLY);
    int in = open("b", O_RDONLY);
    write(out, "one", 3);
    memset(buf, 0, sizeof buf);
    read(in, buf, sizeof buf - 1);
    printf("parent heard: %s\\n", buf);
    close(in);
    close(out);
    wait(NULL);
    unlink("a");
    unlink("b");
    return 0;
}
` }, cmds: ["gcc -o swap swap.c", "./swap"] },
      },
      {
        id: "server", title: "Client and server over two FIFOs",
        text: "The notes' unfinished exercise. The child is the client: it sends each line of its work list, one by one, on <code>req</code> and prints what comes back on <code>resp</code> as <code>reply: LINE</code>. The parent is the server: it reads each request, upper-cases it and writes it to <code>resp</code>. Requests are 3 words, read from stdin by the parent <b>before</b> the fork, and the server stops after serving them all.",
        files: { "server.c": `#include <stdio.h>
#include <string.h>
#include <ctype.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

#define N 3

int main() {
    char words[N][32];
    for (int i = 0; i < N; i++) {
        scanf("%31s", words[i]);
    }
    mkfifo("req", 0600);
    mkfifo("resp", 0600);
    pid_t pid = fork();
    if (pid == 0) {
        // client: for each word, write it to req, read the reply from resp, print it
        return 0;
    }
    // server: N times, read a request from req, upper-case it, write it to resp
    wait(NULL);
    unlink("req");
    unlink("resp");
    return 0;
}
` },
        hint: "Keep each FIFO open for the whole conversation and use one fixed-size record per message (say 32 bytes), so a reply is never glued to the next.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => {
          const r = go(w, "server.c", { stdin: "red green blue\n", schedule: s });
          return r.out === "reply: RED\nreply: GREEN\nreply: BLUE\n" && r.status === 0;
        }) && go(w, "server.c", { stdin: "a b c\n" }).out === "reply: A\nreply: B\nreply: C\n",
        solution: { files: { "server.c": `#include <stdio.h>
#include <string.h>
#include <ctype.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

#define N 3

int main() {
    char words[N][32];
    for (int i = 0; i < N; i++) {
        scanf("%31s", words[i]);
    }
    mkfifo("req", 0600);
    mkfifo("resp", 0600);
    pid_t pid = fork();
    if (pid == 0) {
        int req = open("req", O_WRONLY);
        int resp = open("resp", O_RDONLY);
        for (int i = 0; i < N; i++) {
            char msg[32];
            memset(msg, 0, sizeof msg);
            strcpy(msg, words[i]);
            write(req, msg, sizeof msg);
            char back[32];
            read(resp, back, sizeof back);
            printf("reply: %s\\n", back);
        }
        close(req);
        close(resp);
        return 0;
    }
    int req = open("req", O_RDONLY);
    int resp = open("resp", O_WRONLY);
    for (int i = 0; i < N; i++) {
        char msg[32];
        read(req, msg, sizeof msg);
        for (int j = 0; msg[j]; j++) {
            msg[j] = toupper((unsigned char)msg[j]);
        }
        write(resp, msg, sizeof msg);
    }
    close(req);
    close(resp);
    wait(NULL);
    unlink("req");
    unlink("resp");
    return 0;
}
` }, cmds: ["gcc -o server server.c", "echo red green blue | ./server"] },
      },
      {
        id: "nonblock", title: "Do not block: O_NONBLOCK",
        text: "<code>poll.c</code> opens the FIFO <code>box</code> with <code>O_RDONLY | O_NONBLOCK</code> and reads in a loop. While nothing has arrived, <code>read</code> returns -1; count those attempts and sleep a second between them. When the child's message arrives, print <code>got: hi</code> and <code>tries: N</code> with N at least 1.",
        files: { "poll.c": `#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

int main() {
    mkfifo("box", 0600);
    pid_t pid = fork();
    if (pid == 0) {
        sleep(3);
        int w = open("box", O_WRONLY);
        write(w, "hi", 2);
        close(w);
        return 0;
    }
    int fd = open("box", O_RDONLY | O_NONBLOCK);
    char buf[16];
    memset(buf, 0, sizeof buf);
    int tries = 0;
    // TODO: loop, count the failed reads, sleep(1) between them
    printf("got: %s\\n", buf);
    printf("tries: %d\\n", tries);
    close(fd);
    wait(NULL);
    unlink("box");
    return 0;
}
` },
        hint: "<code>n = read(fd, buf, 15)</code>. If <code>n &gt; 0</code> you have the data and stop. Otherwise count a try and <code>sleep(1)</code>.",
        check: (sh, w) => { const r = go(w, "poll.c"); const m = /^got: hi\ntries: (\d+)\n$/.exec(r.out); return !!m && +m[1] >= 1 && r.status === 0; },
        solution: { files: { "poll.c": `#include <stdio.h>
#include <string.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <sys/wait.h>

int main() {
    mkfifo("box", 0600);
    pid_t pid = fork();
    if (pid == 0) {
        sleep(3);
        int w = open("box", O_WRONLY);
        write(w, "hi", 2);
        close(w);
        return 0;
    }
    int fd = open("box", O_RDONLY | O_NONBLOCK);
    char buf[16];
    memset(buf, 0, sizeof buf);
    int tries = 0;
    while (1) {
        int n = read(fd, buf, 15);
        if (n > 0) {
            break;
        }
        tries++;
        sleep(1);
    }
    printf("got: %s\\n", buf);
    printf("tries: %d\\n", tries);
    close(fd);
    wait(NULL);
    unlink("box");
    return 0;
}
` }, cmds: ["gcc -o poll poll.c", "./poll"] },
      },
    ],
    notes: [
      H("Named pipes"),
      P("A named pipe is a special file that behaves like a pipe. Any process that knows the name and has permission can open it, so the two ends need not be related by a fork. From the shell, <code>mkfifo name</code> creates one, and <code>ls -l</code> shows the type letter <code>p</code>. In C:"),
      CODE(`
#include <sys/types.h>
#include <sys/stat.h>

int mkfifo(const char *path, mode_t mode);
`),
      DIAGRAM("named-pipe"),
      CODE(`
int main() {
    const char *name = "my_pipe";            // any filename, e.g. mypipe.txt
    mode_t perm = 0600;

    int ret = mkfifo(name, perm);
    if (-1 == ret) {
        perror("failed to make named pipe");
        return -1;
    }
    int result = operate_on_file(name);      // open, read, write, close as usual
    if (0 != result) {
        fprintf(stderr, "Failed to use named pipe\\n");
        return result;
    }
    unlink(name);                            // remove the special file: cleanup
    return 0;
}
`),
      NOTE("<b>Correction:</b> the notes write <code>mode_t perm = \"0600\";</code> (a string) and call <code>myfifo</code>. The mode is a number, written in octal as <code>0600</code> (owner read and write), and the function is <code>mkfifo</code>."),
      LIST([
        "A FIFO stays in the filesystem until you <code>unlink</code> it, so always clean up, or the next run fails with \"File exists\".",
        "Opening blocks until the other end is opened: <code>O_RDONLY</code> waits for a writer, <code>O_WRONLY</code> waits for a reader.",
        "Data is still held in a kernel buffer and is gone once read. The file itself stays empty on disk.",
        "A client and server pair needs <b>two</b> FIFOs, one per direction, exactly as with two anonymous pipes. The notes' own challenge, \"set up client server communication with named pipes\", is the server mission above.",
      ]),
      H("Blocking I/O"),
      P("Each file descriptor access can cause a process to block:"),
      LIST([
        "A pipe or file <b>write</b> blocks until there is space available.",
        "A pipe or file <b>read</b> blocks until there is data available.",
        "A blocked process cannot do other useful work. It may miss events and deadlines. Real-time systems cannot afford to wait for I/O.",
      ]),
      P("You can ask for non-blocking behaviour by adding a flag when opening a file, for example <code>open(\"bigfile.bin\", O_NONBLOCK | O_RDONLY)</code>, so that a read with no data returns -1 straight away (with <code>errno</code> set to <code>EAGAIN</code>) instead of waiting. You can also change the mode of an existing descriptor, including stdin, stdout and stderr, with <code>fcntl</code> (<code>F_GETFL</code> and <code>F_SETFL</code> with <code>O_NONBLOCK</code>). Tip from the notes: try the existing flags first."),
      CODE(`
int flags = fcntl(fd, F_GETFL);
fcntl(fd, F_SETFL, flags | O_NONBLOCK);
`),
      P("The other way to avoid blocking on one descriptor is <code>select()</code>, from the previous lesson, which waits for any of many descriptors."),
      H("Deadlock from open order"),
      P("Two processes each open two FIFOs. If A opens <code>a</code> for writing first and then <code>b</code> for reading, while B opens <code>b</code> for writing first and then <code>a</code> for reading, each blocks in its first <code>open</code> waiting for the other, and neither ever reaches its second. The simulator spots a state where every process is blocked and reports a deadlock. The cure is a <b>consistent order</b>: both processes open <code>a</code> first, then <code>b</code>."),
      QUIZ("fifoopen", "A process opens a FIFO with <code>open(name, O_RDONLY)</code> and no other process has it open for writing. What happens?", ["open fails with an error", "open blocks until a writer opens the FIFO", "open succeeds and read returns 0 at once", "The FIFO is deleted"], 1, "By default opening a FIFO for reading blocks until another process opens it for writing (and the same for writing). With O_NONBLOCK the read open succeeds immediately."),
      QUIZ("anonvsnamed", "Which statement about named pipes is correct?", ["Only a parent and its child can use one", "It has a name in the filesystem, so unrelated processes can open it", "It stores its data permanently on disk", "It is two-way"], 1, "The name in the filesystem is the point: any process that can open the path can connect. Like an anonymous pipe it is one-way, it holds its data only in kernel buffers, and it must be unlinked when you are done."),
    ],
  });

  // ---------------------------------------------------------------- i4
  add({
    id: "i4", slug: "shm", title: "Shared memory and mmap", ref: "Lecture 7, Lecture 8",
    brief: [
      P("Instead of copying data through a pipe, processes can <b>share a region of memory</b>. <code>mmap</code> maps memory into your address space. With <code>MAP_SHARED | MAP_ANONYMOUS</code> and a map made <b>before</b> <code>fork</code>, parent and child see the very same bytes, unlike ordinary memory, which fork copies."),
      DIAGRAM("mmap-shared", "Both processes' pages map to the same physical memory."),
      CODE(`
int *p = mmap(NULL, sizeof(int), PROT_READ | PROT_WRITE,
              MAP_SHARED | MAP_ANONYMOUS, -1, 0);
if (fork() == 0) { *p = 42; _exit(0); }
wait(NULL);
printf("%d\\n", *p);       // 42
munmap(p, sizeof(int));
`),
      P("This gives fast communication with a form of synchronisation and concurrency, but you now must coordinate access yourself: sharing memory means the race conditions of the threads chunk can happen between processes too."),
    ],
    missions: [
      {
        id: "malloc", title: "Why malloc does not share",
        text: "<code>share.c</code> uses <code>malloc</code> for a counter the child sets to 42. The parent still prints 0, because the child got a <b>copy</b>. Replace the allocation with a shared anonymous mapping so the parent prints <code>parent sees 42</code>, and unmap it at the end.",
        files: { "share.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

int main() {
    int *counter = malloc(sizeof(int));
    *counter = 0;
    pid_t pid = fork();
    if (pid == 0) {
        *counter = 42;
        return 0;
    }
    wait(NULL);
    printf("parent sees %d\\n", *counter);
    free(counter);
    return 0;
}
` },
        hint: "<code>mmap(NULL, size, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0)</code>, and compare the result with <code>MAP_FAILED</code>.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "share.c", { schedule: s }).out === "parent sees 42\n") && /mmap\s*\(/.test(rd(w, "share.c")) && /munmap\s*\(/.test(rd(w, "share.c")),
        solution: { files: { "share.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

int main() {
    int *counter = mmap(NULL, sizeof(int), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (counter == MAP_FAILED) {
        perror("mmap");
        return 1;
    }
    *counter = 0;
    pid_t pid = fork();
    if (pid == 0) {
        *counter = 42;
        return 0;
    }
    wait(NULL);
    printf("parent sees %d\\n", *counter);
    munmap(counter, sizeof(int));
    return 0;
}
` }, cmds: ["gcc -o share share.c", "./share"] },
      },
      {
        id: "private", title: "MAP_PRIVATE versus MAP_SHARED",
        text: "<code>flags.c</code> maps one int with <code>MAP_PRIVATE</code>, so the child's write is invisible to the parent. Fix the flags so the output is <code>shared: 7</code>.",
        files: { "flags.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

int main() {
    int *v = mmap(NULL, sizeof(int), PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
    *v = 1;
    if (fork() == 0) {
        *v = 7;
        return 0;
    }
    wait(NULL);
    printf("shared: %d\\n", *v);
    return 0;
}
` },
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "flags.c", { schedule: s }).out === "shared: 7\n"),
        solution: { files: { "flags.c": `#include <stdio.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

int main() {
    int *v = mmap(NULL, sizeof(int), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    *v = 1;
    if (fork() == 0) {
        *v = 7;
        return 0;
    }
    wait(NULL);
    printf("shared: %d\\n", *v);
    return 0;
}
` }, cmds: ["gcc -o flags flags.c", "./flags"] },
      },
      {
        id: "squares", title: "Each child fills its own slot",
        text: "<code>squares.c</code> reads n (at most 8). Map an array of n ints. Child k stores k*k in slot k. After reaping them all, the parent prints <code>sum of squares: S</code>.",
        files: { "squares.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    // TODO: map an int array of n slots (use n + 1 so n = 0 is still valid)
    // TODO: fork n children, child k writes k*k into slot k and leaves
    // TODO: reap, then print the sum
    return 0;
}
` },
        check: (sh, w) => [[0, 0], [1, 0], [4, 14], [8, 140]].every(([n, s]) => go(w, "squares.c", { stdin: n + "\n" }).out === "sum of squares: " + s + "\n") && /mmap\s*\(/.test(rd(w, "squares.c")),
        solution: { files: { "squares.c": `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

int main() {
    int n = 0;
    scanf("%d", &n);
    int *slot = mmap(NULL, (n + 1) * sizeof(int), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    for (int k = 0; k < n; k++) {
        if (fork() == 0) {
            slot[k] = k * k;
            return 0;
        }
    }
    while (wait(NULL) > 0) {
    }
    int sum = 0;
    for (int k = 0; k < n; k++) {
        sum += slot[k];
    }
    printf("sum of squares: %d\\n", sum);
    munmap(slot, (n + 1) * sizeof(int));
    return 0;
}
` }, cmds: ["gcc -o squares squares.c", "echo 4 | ./squares"] },
      },
      {
        id: "flag", title: "A message and a ready flag",
        text: "Shared memory needs its own synchronisation. In <code>mailbox.c</code> the parent writes a message into a shared struct and then sets <code>ready = 1</code>. The child waits for <code>ready</code>, polling with <code>usleep(1000)</code>, and prints <code>child read: MESSAGE</code>. Set the message, the flag, and the wait loop.",
        files: { "mailbox.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

struct box {
    volatile int ready;
    char text[64];
};

int main() {
    struct box *b = mmap(NULL, sizeof(struct box), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    b->ready = 0;
    pid_t pid = fork();
    if (pid == 0) {
        // TODO: wait for b->ready, then print the text
        return 0;
    }
    sleep(1);
    // TODO: write "hello from the parent" into b->text, then set ready
    wait(NULL);
    return 0;
}
` },
        hint: "Write the data <b>before</b> the flag, and test the flag in a loop in the child: <code>while (!b-&gt;ready) usleep(1000);</code>.",
        check: (sh, w) => ["parent-first", "child-first"].every(s => go(w, "mailbox.c", { schedule: s }).out === "child read: hello from the parent\n"),
        solution: { files: { "mailbox.c": `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/mman.h>
#include <sys/wait.h>

struct box {
    volatile int ready;
    char text[64];
};

int main() {
    struct box *b = mmap(NULL, sizeof(struct box), PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    b->ready = 0;
    pid_t pid = fork();
    if (pid == 0) {
        while (!b->ready) {
            usleep(1000);
        }
        printf("child read: %s\\n", b->text);
        return 0;
    }
    sleep(1);
    strcpy(b->text, "hello from the parent");
    b->ready = 1;
    wait(NULL);
    return 0;
}
` }, cmds: ["gcc -o mailbox mailbox.c", "./mailbox"] },
      },
    ],
    notes: [
      H("Memory mapping"),
      P("Rather than using a real file, signals or pipes, we can <b>map one memory region of one process to another</b>. Now both are sharing a range of addressable memory. Because the processes touch the same bytes, there is no copying through the kernel on every message, and we do get some synchronisation and concurrency from it."),
      CODE(`
#include <sys/mman.h>

void *mmap(void *addr, size_t length, int prot, int flags, int fildes, off_t offset);
int munmap(void *addr, size_t len);
`),
      TABLE(["Argument", "Meaning"], [
        ["<code>addr</code>", "where you would like it (NULL lets the kernel choose)"],
        ["<code>length</code>", "number of bytes to map"],
        ["<code>prot</code>", "protection: <code>PROT_READ</code>, <code>PROT_WRITE</code>, <code>PROT_EXEC</code>, <code>PROT_NONE</code> combined with |"],
        ["<code>flags</code>", "<code>MAP_SHARED</code> (writes are visible to others) or <code>MAP_PRIVATE</code> (copy-on-write, private), plus <code>MAP_ANONYMOUS</code> for plain memory not backed by a file"],
        ["<code>fildes</code>, <code>offset</code>", "the file and the position to map, or -1 and 0 when anonymous"],
      ]),
      P("<code>mmap</code> returns the address of the mapping, or <code>MAP_FAILED</code> on error. <code>munmap</code> releases it, returning 0 on success. Any mapping made before <code>fork</code> is inherited, which is how parent and child end up with the same region."),
      DIAGRAM("mmap-shared"),
      LIST([
        "With <code>MAP_ANONYMOUS | MAP_SHARED</code> no file is needed. Children forked later share it.",
        "With a real file and <code>MAP_SHARED</code>, writes also go to the file and any unrelated process mapping the same file sees them.",
        "With <code>MAP_PRIVATE</code> each process gets its own copy once it writes. This is the mode behind how the dynamic linker loads libraries and the program text.",
        "Compare the ordinary heap: after <code>fork</code> a <code>malloc</code> block is <b>copied</b> and then diverges. A shared mapping is the exception that stays shared.",
      ]),
      H("What the notes list for IPC"),
      LIST([
        "Files: simple, slow, and needs a way to tell the other side when to look.",
        "Signals: a doorbell, no data.",
        "Pipes: a one-way stream between related processes (named pipes remove that restriction).",
        "Shared memory: fastest, but synchronisation is your job.",
        "Sockets: the same read and write calls on descriptors, but between machines (covered in the later lecture, not simulated).",
      ]),
      WARN("<b>Shared memory has races.</b> If both processes increment the same shared counter without any coordination, some updates are lost. You will see the same problem between threads, and solve it with mutexes and semaphores. The flag-in-memory mission above works because only one side writes each field, and the data is written before the flag."),
      QUIZ("shmwhich", "After <code>fork()</code>, a child writes into a block from <code>malloc</code> and another into a <code>MAP_SHARED | MAP_ANONYMOUS</code> region created before the fork. Which write does the parent see?", ["Both", "Neither", "Only the malloc write", "Only the mmap write"], 3, "fork copies the heap, so the malloc block diverges. The shared mapping refers to the same physical pages in both processes, so the parent sees the child's write once it happens."),
    ],
  });
})(typeof window !== "undefined" ? window : globalThis);
