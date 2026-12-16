(function (g) {
  "use strict";
  const T = Viz.trace;
  const hex = Viz.hex;

  const pointers = () => T({
    code: String.raw`
#include <stdio.h>
int main(void) {
    int x = 5;
    int* pointer;
    pointer = &x;
    *pointer = 7;
    printf("%d\n", x);
    return 0;
}`,
    init: b => b.panel("main", { title: "Process memory" }),
    intro: "x and pointer are two ordinary variables. Watch what ends up inside each one.",
    steps: [
      { line: 3, say: "main starts and gets a stack frame.", run: b => b.frame("main", "main()") },
      { line: 4, say: "x is a 4-byte int holding 5. Note its address: that is what a pointer will store.", run: b => b.v("main", "x", "int", 5) },
      { line: 5, say: "pointer is a variable too (8 bytes on a 64-bit machine). It has no value yet, so it holds garbage.", run: b => b.v("main", "pointer", "int*", "?") },
      { line: 6, say: "&x means the address of x. pointer now holds exactly the address that x lives at.", run: b => b.set("main", "pointer", { ptr: "x" }) },
      { line: 7, say: "*pointer = 7 follows the address and writes 7 at the other end. x changed, though we never wrote to x by name.", run: b => b.set("main", "x", 7) },
      { line: 8, say: "x is 7 now.", run: b => b.print("7") },
      { line: 9, say: "main returns and its frame is popped.", run: b => b.pop("main") },
    ],
  });

  const swap = () => ({
    variants: [
      {
        label: "swap(&x, &y): pass addresses",
        trace: T({
          code: String.raw`
void swap(int *a, int *b) {
    int temp;
    temp = *a;
    *a = *b;
    *b = temp;
}
int main(void) {
    int x = 2;
    int y = 3;
    swap(&x, &y);
    printf("%d %d\n", x, y);
    return 0;
}`,
          init: b => b.panel("main", { title: "Process memory" }),
          steps: [
            { line: 8, say: "main starts.", run: b => b.frame("main", "main()") },
            { line: 9, run: b => b.v("main", "x", "int", 2) },
            { line: 10, run: b => b.v("main", "y", "int", 3) },
            { line: 11, say: "The call passes the addresses of x and y. swap gets its own frame with two pointer parameters.", run: b => { b.frame("main", "swap(a, b)", { ret: "main, line 11" }); b.v("main", "a", "int*", { ptr: "x" }); b.v("main", "b", "int*", { ptr: "y" }); } },
            { line: 2, say: "temp is a local variable of swap.", run: b => b.v("main", "temp", "int", "?") },
            { line: 3, say: "temp = *a: read through a, so temp gets x's value.", run: b => b.set("main", "temp", 2) },
            { line: 4, say: "*a = *b: write y's value into x, through the pointers.", run: b => b.set("main", "x", 3) },
            { line: 5, say: "*b = temp: write the saved value into y.", run: b => b.set("main", "y", 2) },
            { line: 6, say: "swap returns. Its frame is popped but x and y keep the swapped values because swap changed them in main's frame.", run: b => b.pop("main") },
            { line: 12, run: b => b.print("3 2") },
            { line: 13, run: b => b.pop("main") },
          ],
        }),
      },
      {
        label: "swap(x, y): pass copies",
        trace: T({
          code: String.raw`
void swap(int a, int b) {
    int temp;
    temp = a;
    a = b;
    b = temp;
}
int main(void) {
    int x = 2;
    int y = 3;
    swap(x, y);
    printf("%d %d\n", x, y);
    return 0;
}`,
          init: b => b.panel("main", { title: "Process memory" }),
          steps: [
            { line: 8, say: "main starts.", run: b => b.frame("main", "main()") },
            { line: 9, run: b => b.v("main", "x", "int", 2) },
            { line: 10, run: b => b.v("main", "y", "int", 3) },
            { line: 11, say: "C passes arguments by value: swap receives copies of 2 and 3 in its own frame.", run: b => { b.frame("main", "swap(a, b)", { ret: "main, line 11" }); b.v("main", "a", "int", 2); b.v("main", "b", "int", 3); } },
            { line: 2, run: b => b.v("main", "temp", "int", "?") },
            { line: 3, run: b => b.set("main", "temp", 2) },
            { line: 4, say: "Only swap's own a changes.", run: b => b.set("main", "a", 3) },
            { line: 5, run: b => b.set("main", "b", 2) },
            { line: 6, say: "The frame is popped and the swapped copies vanish with it.", run: b => b.pop("main") },
            { line: 12, say: "x and y were never touched. This is why swap needs pointers.", run: b => b.print("2 3") },
            { line: 13, run: b => b.pop("main") },
          ],
        }),
      },
    ],
  });

  const stringWalk = () => {
    const chars = ["h", "e", "l", "l", "o", "\\0"];
    const steps = [
      { line: 1, say: "main starts.", run: b => b.frame("main", "main()") },
      { line: 2, say: "An array is a run of consecutive bytes. The string \"hello\" needs 6: five letters and the terminating \\0.", run: b => b.v("main", "string", "char[6]", { arr: chars, hot: 0 }) },
      { line: 3, say: "An array name used as a value is the address of its first element. ptr starts at string[0].", run: b => b.v("main", "ptr", "char*", { ptr: "string", idx: 0 }) },
    ];
    for (let i = 0; i < 5; i++) {
      steps.push({ line: 4, say: `*ptr is '${chars[i]}', which is not '\\0', so the loop runs.`, run: b => b.set("main", "string", { arr: chars, hot: i }) });
      steps.push({ line: 5, say: `Print the character ptr points at: '${chars[i]}'.`, run: b => b.print(chars[i], null, true) });
      steps.push({ line: 6, say: `ptr++ moves by one element. For a char that is one byte, so the address goes up by 1.`, run: b => { b.set("main", "ptr", { ptr: "string", idx: i + 1 }); b.set("main", "string", { arr: chars, hot: i + 1 }); } });
    }
    steps.push({ line: 4, say: "Now *ptr is \\0, which is 0, which C treats as false. The loop ends.", run: b => b.set("main", "string", { arr: chars, hot: 5 }) });
    steps.push({ line: 8, run: b => b.pop("main") });
    return T({
      code: String.raw`
int main(void) {
    char string[] = "hello";
    char * ptr = string;
    while (*ptr != '\0') {
        printf("%c", *ptr);
        ptr++;
    }
    return 0;
}`,
      init: b => b.panel("main", { title: "Process memory" }),
      steps,
    });
  };

  const passByCopy = () => T({
    code: String.raw`
struct Date { int day; int month; int year; };
void function(struct Date date) {
    date.year = 2026;
}
int main() {
    struct Date today = {16, 3, 2025};
    function(today);
    printf("%d\n", today.year);
    return 0;
}`,
    init: b => b.panel("main", { title: "Process memory" }),
    steps: [
      { line: 6, run: b => b.frame("main", "main()") },
      { line: 7, say: "A struct is a block of fields laid out together: here three ints, 12 bytes.", run: b => b.v("main", "today", "struct Date", { raw: "{16, 3, 2025}" }, { size: 12 }) },
      { line: 8, say: "Calling function(today) copies the whole struct into the new frame.", run: b => { b.frame("main", "function(date)", { ret: "main, line 8" }); b.v("main", "date", "struct Date", { raw: "{16, 3, 2025}" }, { size: 12 }); } },
      { line: 3, say: "Only the copy changes.", run: b => b.set("main", "date", { raw: "{16, 3, 2026}" }) },
      { line: 4, run: b => b.pop("main") },
      { line: 9, say: "main's struct is untouched. To change the caller's struct, pass a pointer and use ->.", run: b => b.print("2025") },
      { line: 10, run: b => b.pop("main") },
    ],
  });

  const factorial = () => T({
    code: String.raw`
int factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}
int main(void) {
    int r = factorial(3);
    printf("%d\n", r);
    return 0;
}`,
    init: b => b.panel("main", { title: "Process memory" }),
    steps: [
      { line: 5, run: b => b.frame("main", "main()") },
      { line: 6, say: "r exists but has no value until factorial returns.", run: b => b.v("main", "r", "int", "?") },
      { line: 1, say: "Each call gets a frame holding its parameters, locals and where to return to.", run: b => { b.frame("main", "factorial(n)", { ret: "main, line 6" }); b.v("main", "n", "int", 3); } },
      { line: 2, say: "3 <= 1 is false, so carry on." },
      { line: 3, say: "To compute 3 * factorial(2), the call must wait. A new frame goes on top.", run: b => { b.frame("main", "factorial(n)", { ret: "factorial, line 3" }); b.v("main", "n", "int", 2); } },
      { line: 3, say: "Same again for factorial(1).", run: b => { b.frame("main", "factorial(n)", { ret: "factorial, line 3" }); b.v("main", "n", "int", 1); } },
      { line: 2, say: "n <= 1: return 1. This frame is popped and the one below becomes active.", run: b => b.pop("main") },
      { line: 3, say: "2 * 1 = 2. Return and pop.", run: b => b.pop("main") },
      { line: 3, say: "3 * 2 = 6. Return and pop.", run: b => { b.pop("main"); b.set("main", "r", 6); } },
      { line: 7, run: b => b.print("6") },
      { line: 8, run: b => b.pop("main") },
    ],
  });

  const dangling = () => T({
    code: String.raw`
struct Date * function() {
    struct Date date;
    date.day = 12;
    return &date;
}
int main() {
    struct Date * today = function();
    printf("day: %d\n", today->day);
    return 0;
}`,
    init: b => b.panel("main", { title: "Process memory" }),
    steps: [
      { line: 7, run: b => b.frame("main", "main()") },
      { line: 8, run: b => b.v("main", "today", "struct Date*", "?") },
      { line: 1, say: "function gets a frame. date is a local variable that lives inside it.", run: b => { b.frame("main", "function()", { ret: "main, line 8" }); b.v("main", "date", "struct Date", "?", { size: 12 }); } },
      { line: 3, run: b => b.set("main", "date", { raw: "{day = 12, ...}" }) },
      { line: 4, say: "We return the address of date. But returning pops the frame, so that memory is about to be given to the next call.", run: b => {
        const a = b.find("main", "date").a;
        b.pop("main");
        b.set("main", "today", { raw: hex(a) + " (that frame is gone)", cls: "val-dangling" });
      } },
      { line: 9, say: "today points into memory that no longer belongs to us. Reading it is undefined behaviour. In the notes this ended in a crash.", run: b => b.print("Segmentation fault (core dumped)", "os") },
    ],
  });

  const heap = () => ({
    variants: [
      {
        label: "Correct: allocate, use, free",
        trace: T({
          code: String.raw`
int main(void) {
    int *nums = malloc(sizeof(int) * 10);
    if (nums == NULL) return 1;
    nums[0] = 42;
    free(nums);
    nums = NULL;
    return 0;
}`,
          init: b => b.panel("main", { title: "Process memory" }),
          steps: [
            { line: 1, run: b => b.frame("main", "main()") },
            { line: 2, say: "nums is a pointer variable, and it lives on the stack. The 40 bytes it will point to live on the heap.", run: b => { b.v("main", "nums", "int*", "?"); b.alloc("main", "h1", 40, "sizeof(int) * 10"); b.set("main", "nums", { heap: "h1" }); } },
            { line: 3, say: "malloc returns NULL when it fails, so always check." },
            { line: 4, run: b => b.heapSet("main", "h1", "nums[0] = 42") },
            { line: 5, say: "free hands the block back. nums still holds the old address, but we must not use it.", run: b => b.free("main", "h1") },
            { line: 6, say: "Setting the pointer to NULL makes accidental use obvious.", run: b => b.set("main", "nums", "NULL") },
            { line: 7, run: b => b.pop("main") },
          ],
        }),
      },
      {
        label: "Bug: forget to free (leak)",
        trace: T({
          code: String.raw`
int main(void) {
    int *nums = malloc(sizeof(int) * 10);
    nums[0] = 42;
    return 0;
}`,
          init: b => b.panel("main", { title: "Process memory" }),
          steps: [
            { line: 1, run: b => b.frame("main", "main()") },
            { line: 2, run: b => { b.v("main", "nums", "int*", "?"); b.alloc("main", "h1", 40, "sizeof(int) * 10"); b.set("main", "nums", { heap: "h1" }); } },
            { line: 3, run: b => b.heapSet("main", "h1", "nums[0] = 42") },
            { line: 4, say: "main returns and its frame, including the pointer nums, is popped. The heap block is not: nothing frees it for us in C, and now nothing points to it. That is a memory leak.", run: b => { b.pop("main"); b.p("main").heap[0].label = "leaked"; b.panel("main", { note: "Leak: still allocated, but nothing can reach it." }); } },
          ],
        }),
      },
      {
        label: "Bug: use after free",
        trace: T({
          code: String.raw`
int main(void) {
    int *nums = malloc(sizeof(int) * 10);
    nums[0] = 42;
    free(nums);
    printf("%d\n", nums[0]);
    return 0;
}`,
          init: b => b.panel("main", { title: "Process memory" }),
          steps: [
            { line: 1, run: b => b.frame("main", "main()") },
            { line: 2, run: b => { b.v("main", "nums", "int*", "?"); b.alloc("main", "h1", 40, "sizeof(int) * 10"); b.set("main", "nums", { heap: "h1" }); } },
            { line: 3, run: b => b.heapSet("main", "h1", "nums[0] = 42") },
            { line: 4, say: "The block is freed, but the pointer still holds its address.", run: b => b.free("main", "h1") },
            { line: 5, say: "Reading through nums now is undefined behaviour. It might print 42, garbage, or crash.", run: b => b.print("(undefined behaviour)", "os") },
            { line: 6, run: b => b.pop("main") },
          ],
        }),
      },
    ],
  });

  const linkedList = () => {
    const nodeVal = (v, next) => ({ raw: `value ${v} | next ${next}` });
    return T({
      code: String.raw`
struct node {
    int value;
    struct node* next;
};
int main(void) {
    struct node* head = list_init(1);
    list_add(&head, 2);
    list_add(&head, 3);
    list_free(&head);
    return 0;
}`,
      init: b => b.panel("main", { title: "Process memory" }),
      steps: [
        { line: 5, run: b => { b.frame("main", "main()"); b.v("main", "head", "struct node*", "?"); } },
        { line: 6, say: "list_init mallocs one node on the heap and returns its address.", run: b => { b.alloc("main", "n1", 16, "", nodeVal(1, "NULL")); b.set("main", "head", { heap: "n1" }); } },
        { line: 7, say: "list_add mallocs a new node and links the last node to it. It takes &head (a pointer to the pointer) so it could also change head itself.", run: b => { b.alloc("main", "n2", 16, "", nodeVal(2, "NULL")); b.heapSet("main", "n1", nodeVal(1, "→ n2")); } },
        { line: 8, run: b => { b.alloc("main", "n3", 16, "", nodeVal(3, "NULL")); b.heapSet("main", "n2", nodeVal(2, "→ n3")); } },
        { line: 9, say: "list_free walks the list, freeing each node (saving next before the free), then sets head to NULL.", run: b => { b.free("main", "n1"); b.free("main", "n2"); b.free("main", "n3"); b.set("main", "head", "NULL"); } },
        { line: 10, run: b => b.pop("main") },
      ],
    });
  };

  const FORK_CODE = String.raw`
int main() {
    printf("Hello: %d\n", getpid());
    int result = fork();
    char * owner = "parent";
    if (result == 0) {
        printf("I am the child: %d\n", getpid());
        owner = "child";
    } else {
        usleep(10);
        printf("I am the parent: %d\n", getpid());
    }
    printf("%s world\n", owner);
    return 0;
}`;

  const forkTrace = childFirst => {
    const steps = [
      { line: 2, who: "parent", say: "One process so far, PID 58.", run: b => b.print("Hello: 58", "parent") },
      { line: 3, who: null, say: "fork() copies the whole process: stack, heap, program counter. Both now resume after this line. Notice the child's variables sit at the same addresses: it has its own copy of the same virtual layout.", run: b => {
        b.copyPanel("parent", "child", { title: "Child process", pid: 59, status: "running" });
        b.v("parent", "result", "int", 59);
        b.v("child", "result", "int", 0);
      } },
      { line: 4, say: "Both run this line, but each has its own owner variable.", run: b => { b.v("parent", "owner", "char*", "parent"); b.v("child", "owner", "char*", "parent"); } },
    ];
    const parentElse = [
      { line: 5, who: "parent", say: "In the parent, result is 59 (the child's PID), not 0: take the else branch." },
    ];
    const parentSleep = { line: 9, who: "parent", say: "usleep pauses the parent briefly, which gives the scheduler a chance to run the child.", run: b => b.status("parent", "sleeping") };
    const parentFinish = [
      { line: 10, who: "parent", say: "The parent wakes.", run: b => { b.status("parent", "running"); b.print("I am the parent: 58", "parent"); } },
      { line: 12, who: "parent", run: b => b.print("parent world", "parent") },
      { line: 13, who: "parent", run: b => b.status("parent", "exited") },
    ];
    const childRun = [
      { line: 5, who: "child", say: "In the child, fork returned 0, so the if branch runs." },
      { line: 6, who: "child", run: b => b.print("I am the child: 59", "child") },
      { line: 7, who: "child", say: "Changing owner here does not affect the parent's owner: separate copies.", run: b => b.set("child", "owner", "child") },
      { line: 12, who: "child", run: b => b.print("child world", "child") },
      { line: 13, who: "child", run: b => b.status("child", "exited") },
    ];
    if (childFirst) steps.push(...parentElse, parentSleep, ...childRun, ...parentFinish);
    else steps.push(...parentElse, { line: 10, who: "parent", say: "usleep(10) is so short that the scheduler has not run the child yet, so the parent carries on.", run: b => b.print("I am the parent: 58", "parent") }, { line: 12, who: "parent", run: b => b.print("parent world", "parent") }, { line: 13, who: "parent", run: b => b.status("parent", "exited") }, ...childRun);
    return T({
      code: FORK_CODE,
      init: b => { b.panel("parent", { title: "Parent process", pid: 58, status: "running" }); b.frame("parent", "main()"); },
      steps,
    });
  };

  const fork = () => ({
    variants: [
      { label: "Child scheduled first", trace: forkTrace(true) },
      { label: "Parent scheduled first", trace: forkTrace(false) },
    ],
  });

  const exec = () => T({
    code: String.raw`
int main() {
    printf("Hello : %d\n", getpid());
    int result = execl("/usr/bin/echo", "echo", "Moe", NULL);
    if (-1 == result) {
        perror("could not exec program");
    }
    printf("never reached\n");
    return 0;
}`,
    init: b => { b.panel("proc", { title: "Process", pid: 4121, status: "running" }); b.frame("proc", "main()"); },
    steps: [
      { line: 2, say: "A normal process with PID 4121.", run: b => b.print("Hello : 4121", "proc") },
      { line: 3, say: "execl asks the OS to replace this program with /usr/bin/echo, passing it the arguments.", run: b => b.v("proc", "result", "int", "?") },
      { line: null, say: "If it works, the old program is gone: stack, heap and variables included. Same process, same PID, new program. Anything you wanted to keep must travel through the arguments.", run: b => {
        const p = b.p("proc");
        p.frames = [];
        p.sp = 0;
        b.panel("proc", { title: "Same process, now running echo", note: "Old image replaced. The old heap needs no free." });
        b.frame("proc", "main() of echo");
        b.v("proc", "argv", "char*[]", { raw: "[\"echo\", \"Moe\"]" }, { size: 16 });
      } },
      { line: null, say: "echo does its job.", run: b => b.print("Moe", "proc") },
      { line: null, say: "Lines 4 to 8 of the original program never run. execl only returns, with -1, when it fails (for example, wrong path).", run: b => b.status("proc", "exited") },
    ],
  });

  const waitCode = String.raw`
int main() {
    pid_t pid = fork();
    if (pid == 0) {
        printf("child working\n");
        return 1;
    } else {
        int status;
        pid_t done = wait(&status);
        printf("Child %d has finished\n", done);
    }
    return 0;
}`;

  const zombieCode = String.raw`
int main() {
    pid_t pid = fork();
    if (pid == 0) {
        return 1;
    } else {
        sleep(30);
        wait(NULL);
    }
    return 0;
}`;

  const wait = () => ({
    variants: [
      {
        label: "Parent calls wait()",
        trace: T({
          code: waitCode,
          init: b => { b.panel("parent", { title: "Parent process", pid: 58, status: "running" }); b.frame("parent", "main()"); },
          steps: [
            { line: 2, who: null, say: "fork creates the child, PID 59.", run: b => { b.copyPanel("parent", "child", { title: "Child process", pid: 59, status: "running" }); b.v("parent", "pid", "pid_t", 59); b.v("child", "pid", "pid_t", 0); } },
            { line: 7, who: "parent", say: "The parent takes the else branch.", run: b => b.v("parent", "status", "int", "?") },
            { line: 8, who: "parent", say: "wait() blocks the parent until a child exits.", run: b => b.status("parent", "waiting") },
            { line: 4, who: "child", run: b => b.print("child working", "child") },
            { line: 5, who: "child", say: "The child returns 1: its exit status.", run: b => b.status("child", "exited") },
            { line: 8, who: "parent", say: "The parent wakes. wait returns the child's PID and fills in status. The kernel can now discard the child's entry.", run: b => { b.status("parent", "running"); b.set("parent", "status", 256); b.v("parent", "done", "pid_t", 59); b.drop("child"); } },
            { line: 9, who: "parent", run: b => b.print("Child 59 has finished", "parent") },
            { line: 11, who: "parent", run: b => b.status("parent", "exited") },
          ],
        }),
      },
      {
        label: "Parent never waits (zombie)",
        trace: T({
          code: zombieCode,
          init: b => { b.panel("parent", { title: "Parent process", pid: 58, status: "running" }); b.frame("parent", "main()"); },
          steps: [
            { line: 2, who: null, run: b => { b.copyPanel("parent", "child", { title: "Child process", pid: 59, status: "running" }); b.v("parent", "pid", "pid_t", 59); b.v("child", "pid", "pid_t", 0); } },
            { line: 6, who: "parent", say: "The parent goes off to sleep for 30 seconds.", run: b => b.status("parent", "sleeping") },
            { line: 4, who: "child", say: "The child finishes straight away.", run: b => { b.status("child", "zombie"); b.panel("child", { note: "Finished, but nobody has collected its exit status, so the kernel must keep its entry. That is a zombie." }); } },
            { line: 7, who: "parent", say: "Thirty seconds later the parent calls wait(): the zombie is reaped and disappears.", run: b => { b.status("parent", "running"); b.drop("child"); } },
            { line: 9, who: "parent", run: b => b.status("parent", "exited") },
          ],
        }),
      },
    ],
  });

  const signal = () => T({
    code: String.raw`
int interrupted = 0;
void impatient(int arg) {
    interrupted = 1;
}
int main() {
    signal(SIGINT, impatient);
    while (!interrupted) {
        usleep(10);
    }
    printf("Woops Interrupted");
    return 0;
}`,
    init: b => { b.panel("main", { title: "Process", pid: 77, status: "running" }); b.v("main", "interrupted", "int", 0, { static: true }); },
    steps: [
      { line: 5, run: b => b.frame("main", "main()") },
      { line: 6, say: "signal() registers impatient as the function to call when SIGINT arrives. It is passed as a function pointer.", run: b => b.share("handler", "SIGINT → impatient()") },
      { line: 7, say: "interrupted is 0, so !interrupted is true: loop." },
      { line: 8, say: "The loop sleeps briefly, over and over." },
      { line: 7, say: "Still 0, loop again." },
      { line: 8, say: "The user presses Ctrl+C. The OS marks SIGINT as pending for this process.", run: b => b.share("kernel", "SIGINT pending (Ctrl+C)") },
      { line: 2, say: "Execution is interrupted mid-loop and the handler is called on top of main's frame. Nothing is skipped: main will carry on where it stopped.", run: b => { b.frame("main", "impatient(arg)", { ret: "main, line 8" }); b.v("main", "arg", "int", 2); b.share("kernel", null); } },
      { line: 3, say: "The handler only sets a flag, which keeps it short.", run: b => b.set("main", "interrupted", 1) },
      { line: 4, run: b => b.pop("main") },
      { line: 7, say: "Back in the loop: the flag is now 1, so the loop ends." },
      { line: 10, run: b => b.print("Woops Interrupted", "main") },
      { line: 11, run: b => b.status("main", "exited") },
    ],
  });

  const PIPE_CODE = String.raw`
int main() {
    int fd[2];
    pipe(fd);
    pid_t child = fork();
    if (child == 0) {
        char buffer[128];
        read(fd[0], buffer, 128);
        printf("child read: %s\n", buffer);
    } else {
        write(fd[1], "Hello", 5);
    }
    return 0;
}`;

  const FDS = [{ n: 0, t: "stdin" }, { n: 1, t: "stdout" }, { n: 2, t: "stderr" }, { n: 3, t: "pipe: read end" }, { n: 4, t: "pipe: write end" }];

  const pipeTrace = readerFirst => {
    const steps = [
      { line: 2, who: "parent", run: b => b.v("parent", "fd", "int[2]", { arr: ["?", "?"] }) },
      { line: 3, say: "pipe() makes a one-way buffer inside the kernel and fills fd with two file descriptors. 0, 1 and 2 are already taken, so they are 3 (read end) and 4 (write end).", run: b => { b.set("parent", "fd", { arr: [3, 4] }); b.fds("parent", FDS); b.share("pipe", "empty (kernel buffer)"); } },
      { line: 4, who: null, say: "fork copies the file descriptor table too: both processes now hold both ends of the same pipe.", run: b => {
        b.copyPanel("parent", "child", { title: "Child process", pid: 59, status: "running" });
        b.v("parent", "child", "pid_t", 59);
        b.v("child", "child", "pid_t", 0);
      } },
    ];
    const childRead = [
      { line: 5, who: "child", say: "In the child, fork returned 0.", run: b => b.v("child", "buffer", "char[128]", { raw: "(empty)" }, { size: 128 }) },
      { line: 7, who: "child", say: readerFirst ? "read() on an empty pipe blocks: the child sleeps until something arrives." : "The pipe already holds data, so read returns immediately.", run: b => { if (readerFirst) b.status("child", "blocked"); } },
    ];
    const parentWrite = { line: 10, who: "parent", say: "The parent writes 5 bytes into the write end. They sit in the kernel's buffer.", run: b => b.share("pipe", "\"Hello\" (5 bytes)") };
    const childGets = [
      { line: 7, who: "child", say: "read returns with the 5 bytes and the child wakes up.", run: b => { b.status("child", "running"); b.set("child", "buffer", { raw: "\"Hello\"" }); b.share("pipe", "empty (kernel buffer)"); } },
      { line: 8, who: "child", run: b => b.print("child read: Hello", "child") },
      { line: 12, who: "child", run: b => b.status("child", "exited") },
    ];
    const parentDone = { line: 12, who: "parent", run: b => b.status("parent", "exited") };
    if (readerFirst) steps.push(...childRead, parentWrite, ...childGets.slice(0, 1), ...childGets.slice(1), parentDone);
    else steps.push(parentWrite, parentDone, ...childRead, ...childGets);
    return T({
      code: PIPE_CODE,
      init: b => { b.panel("parent", { title: "Parent process", pid: 58, status: "running" }); b.frame("parent", "main()"); },
      steps,
    });
  };

  const pipe = () => ({
    variants: [
      { label: "Child reads before the parent writes", trace: pipeTrace(true) },
      { label: "Parent writes first", trace: pipeTrace(false) },
    ],
  });

  g.TRACES = { pointers, swap, stringWalk, passByCopy, factorial, dangling, heap, linkedList, fork, exec, wait, signal, pipe };
})(window);
