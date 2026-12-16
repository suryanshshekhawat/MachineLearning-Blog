(function (g) {
  "use strict";
  const { P, H, CODE, NOTE, WARN, LIST, TABLE, QUIZ, DIAGRAM, add } = g.COURSE;
  const C = String.raw;

  const A = (...a) => ["./a.out"].concat(a.map(String));
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const code = (w, f) => strip(w.read(f) || "");
  const count = (s, re) => (s.match(re) || []).length;
  const R = (w, f, o) => {
    try { return w.run(f, o || {}); } catch (e) { return { out: "", err: String(e), status: -1 }; }
  };
  const sweep = (w, f, args, n) => {
    const rs = [R(w, f, { args, threadSchedule: "cooperative" })];
    for (let s = 1; s <= n; s++) rs.push(R(w, f, { args, threadSchedule: "preemptive", seed: s }));
    return rs;
  };
  const allExact = (rs, text) => rs.every(r => r.status === 0 && r.out === text);
  const lines = r => r.out.split("\n").filter(x => x !== "");

  // =================================================================== t1
  const HELLO = C`
#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

pthread_t my_thread;

void *threadF(void *arg) {
    printf("Hello from our first POSIX thread\n");
    sleep(2);
    return 0;
}

int main(void) {
    pthread_create(&my_thread, NULL, threadF, NULL);
    printf("Hello from the main thread.\n");
    pthread_join(my_thread, NULL);
    return 0;
}
`;

  add({
    id: "t1", slug: "threads", title: "Threads and pthreads", ref: "Lecture 9",
    brief: [
      P(`A <b>thread</b> is a series of instructions executed in the memory context of a process. All threads of a process share its virtual memory: the code, the static data and the heap. Each thread has its own thread ID, program counter, registers and stack. Creating a thread is much cheaper than forking, because nothing is copied.`),
      DIAGRAM("process-vs-thread"),
      P(`With POSIX threads you start a thread with <code>pthread_create</code> and wait for it with <code>pthread_join</code>, which is the thread version of <code>wait</code>. Compile with <code>-lpthread</code>. You cannot know which thread runs first, so never rely on it.`),
      CODE(C`
pthread_t tid;
pthread_create(&tid, NULL, threadF, NULL);
pthread_join(tid, NULL);
`),
    ],
    missions: [
      {
        id: "hello", title: "Compile and run your first thread",
        text: `Compile <code>hello.c</code> with the pthread library (<code>-lpthread</code>) into a program called <code>hello</code>, then run it. You should see a line from the main thread and a line from the new thread.`,
        files: { "hello.c": HELLO },
        hint: `<code>gcc -o hello hello.c -lpthread</code>, then <code>./hello</code>.`,
        check: (sh, w) => w.ranHere(/gcc\b.*-lpthread/) && w.outHas(/\.\/hello\b/, "Hello from our first POSIX thread") && w.outHas(/\.\/hello\b/, "Hello from the main thread."),
        solution: { cmds: ["gcc -o hello hello.c -lpthread", "./hello"] },
      },
      {
        id: "squares", title: "Pass arguments, return values",
        text: `Write <code>squares.c</code>: <code>./squares N</code> starts N threads (N is at most 16). Thread i must return <code>i*i</code> through <code>pthread_join</code>. The main thread joins them in order and prints <code>thread i returned v</code>, one line per thread.`,
        files: {
          "squares.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define MAX 16

void *square(void *arg) {
    long id = (long)arg;
    /* TODO: return id * id as the thread result */
    return NULL;
}

int main(int argc, char **argv) {
    int n = atoi(argv[1]);
    pthread_t tid[MAX];
    /* TODO: create n threads, passing each its index */
    /* TODO: join them in order and print "thread i returned v" */
    return 0;
}
`,
        },
        hint: `Pass the index as <code>(void *)(long)i</code>. Return <code>(void *)(id * id)</code>. Receive it with <code>void *ret; pthread_join(tid[i], &amp;ret);</code> and print <code>(long)ret</code>.`,
        check: (sh, w) => {
          if (!/pthread_create/.test(code(w, "squares.c"))) return false;
          return [3, 6, 1].every(n => {
            let e = "";
            for (let i = 0; i < n; i++) e += `thread ${i} returned ${i * i}\n`;
            const r = R(w, "squares.c", { args: A(n) });
            return r.status === 0 && r.out === e;
          });
        },
        solution: {
          files: {
            "squares.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define MAX 16

void *square(void *arg) {
    long id = (long)arg;
    return (void *)(id * id);
}

int main(int argc, char **argv) {
    int n = atoi(argv[1]);
    pthread_t tid[MAX];
    int i;
    for (i = 0; i < n; i++) {
        pthread_create(&tid[i], NULL, square, (void *)(long)i);
    }
    for (i = 0; i < n; i++) {
        void *ret;
        pthread_join(tid[i], &ret);
        printf("thread %d returned %ld\n", i, (long)ret);
    }
    return 0;
}
`,
          },
        },
      },
      {
        id: "join", title: "Fix the missing join",
        text: `The workers in <code>join.c</code> never get to say they are done, because <code>main</code> returns first and that ends every thread. Fix it so the output is the three <code>worker N done</code> lines in order, followed by <code>main is finished</code>.`,
        files: {
          "join.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

void *worker(void *arg) {
    long id = (long)arg;
    sleep(id + 1);
    printf("worker %ld done\n", id);
    return NULL;
}

int main(void) {
    pthread_t tid[3];
    long i;
    for (i = 0; i < 3; i++) {
        pthread_create(&tid[i], NULL, worker, (void *)i);
    }
    printf("main is finished\n");
    return 0;
}
`,
        },
        hint: `Join every thread before the final <code>printf</code>.`,
        check: (sh, w) => {
          const s = code(w, "join.c");
          if (!/pthread_join/.test(s) || !/pthread_create/.test(s)) return false;
          const e = "worker 0 done\nworker 1 done\nworker 2 done\nmain is finished\n";
          return allExact([R(w, "join.c", { threadSchedule: "cooperative" }), R(w, "join.c", { threadSchedule: "preemptive", seed: 3 })], e);
        },
        solution: {
          files: {
            "join.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

void *worker(void *arg) {
    long id = (long)arg;
    sleep(id + 1);
    printf("worker %ld done\n", id);
    return NULL;
}

int main(void) {
    pthread_t tid[3];
    long i;
    for (i = 0; i < 3; i++) {
        pthread_create(&tid[i], NULL, worker, (void *)i);
    }
    for (i = 0; i < 3; i++) {
        pthread_join(tid[i], NULL);
    }
    printf("main is finished\n");
    return 0;
}
`,
          },
        },
      },
      {
        id: "mainexit", title: "Let main leave with pthread_exit",
        text: `In <code>exitmain.c</code> the process ends as soon as <code>main</code> returns, killing the workers. Without calling <code>pthread_join</code>, change how <code>main</code> ends so the workers still finish. Expected output: <code>main is finished</code> first, then the three worker lines.`,
        files: {
          "exitmain.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

void *worker(void *arg) {
    long id = (long)arg;
    sleep(id + 1);
    printf("worker %ld done\n", id);
    return NULL;
}

int main(void) {
    pthread_t tid[3];
    long i;
    for (i = 0; i < 3; i++) {
        pthread_create(&tid[i], NULL, worker, (void *)i);
    }
    printf("main is finished\n");
    return 0;
}
`,
        },
        hint: `<code>pthread_exit(NULL)</code> ends only the calling thread. The process lives on until the last thread ends.`,
        check: (sh, w) => {
          const s = code(w, "exitmain.c");
          if (!/pthread_exit\s*\(/.test(s) || /pthread_join/.test(s)) return false;
          return allExact([R(w, "exitmain.c", { threadSchedule: "cooperative" }), R(w, "exitmain.c", { threadSchedule: "preemptive", seed: 5 })], "main is finished\nworker 0 done\nworker 1 done\nworker 2 done\n");
        },
        solution: {
          files: {
            "exitmain.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

void *worker(void *arg) {
    long id = (long)arg;
    sleep(id + 1);
    printf("worker %ld done\n", id);
    return NULL;
}

int main(void) {
    pthread_t tid[3];
    long i;
    for (i = 0; i < 3; i++) {
        pthread_create(&tid[i], NULL, worker, (void *)i);
    }
    printf("main is finished\n");
    pthread_exit(NULL);
}
`,
          },
        },
      },
      {
        id: "heapret", title: "Return a result from the heap",
        text: `<code>heapret.c</code> crashes because the thread returns <code>NULL</code>. Make <code>sum_to</code> compute 1+2+...+n, store it in memory from <code>malloc</code> and return the pointer. Never return the address of a local variable: the thread's stack is gone after the join. <code>main</code> already prints the result and frees it.`,
        files: {
          "heapret.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

void *sum_to(void *arg) {
    long n = (long)arg;
    /* TODO: allocate a long on the heap, store 1+2+...+n in it, return it */
    return NULL;
}

int main(int argc, char **argv) {
    long n = atol(argv[1]);
    pthread_t tid;
    void *ret;
    pthread_create(&tid, NULL, sum_to, (void *)n);
    pthread_join(tid, &ret);
    long *result = (long *)ret;
    printf("sum of 1..%ld = %ld\n", n, *result);
    free(result);
    return 0;
}
`,
        },
        check: (sh, w) => {
          if (!/malloc\s*\(/.test(code(w, "heapret.c"))) return false;
          return [[10, 55], [100, 5050], [1, 1]].every(([n, s]) => {
            const r = R(w, "heapret.c", { args: A(n) });
            return r.status === 0 && r.out === `sum of 1..${n} = ${s}\n`;
          });
        },
        solution: {
          files: {
            "heapret.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

void *sum_to(void *arg) {
    long n = (long)arg;
    long *total = malloc(sizeof(long));
    long i;
    *total = 0;
    for (i = 1; i <= n; i++) {
        *total += i;
    }
    return total;
}

int main(int argc, char **argv) {
    long n = atol(argv[1]);
    pthread_t tid;
    void *ret;
    pthread_create(&tid, NULL, sum_to, (void *)n);
    pthread_join(tid, &ret);
    long *result = (long *)ret;
    printf("sum of 1..%ld = %ld\n", n, *result);
    free(result);
    return 0;
}
`,
          },
        },
      },
    ],
    notes: [
      H("Sockets, briefly"),
      P(`A socket is used through a low-level file descriptor: <code>open</code>, <code>read</code>, <code>write</code>, <code>close</code>. The data follows the TCP/IP protocol, which is an ordered stream of bytes. You will not need a network in this course, but it is the same fd model you used for files and pipes.`),
      H("Forms of parallelism"),
      LIST([
        `<b>Task parallelism.</b> A program is a set of logical steps. Some depend on each other and some are independent. Independent steps can run in parallel. A <b>task-dependency graph</b> captures this.`,
        `<b>Data parallelism.</b> One task is split into several pieces of the same work on different data, which can run at the same time. Task and data parallelism can be combined.`,
      ]),
      NOTE(`Parallel computing is not free. If the cost of communication between tasks (handover) and of the protocols that manage them is larger than the gain, the serial program is better. When you create dependencies, keep them to the minimum needed.`),
      P(`Who does the parallelising? The compiler would be nice (<b>implicit parallelism</b>), but in practice the programmer does it (<b>explicit parallelism</b>). In a plain program, T1, T2 and T3 run one after another. We need a way to say that they may run at the same time, and POSIX threads are that way.`),
      H("What a thread is"),
      LIST([
        `A thread is a series of instructions executed in the memory context of a process.`,
        `It shares the process's virtual memory with all other threads: the <b>heap</b>, the <b>static</b> data and the <b>code</b>.`,
        `It has its own <b>thread ID</b>, <b>program counter</b>, <b>registers</b> and <b>stack</b>.`,
      ]),
      NOTE(`<b>Correction:</b> the lecture notes say a thread is given a stack pointer in static memory and that its values are stored in the heap. The accurate version is simpler: every thread gets its own stack, carved out of the same shared address space when it is created. Processes copy the whole memory image, which is usually large. A thread only needs a new stack and a new set of registers, so it is much cheaper.`),
      P(`On a real Linux machine <code>ps -eLf</code> lists every thread (one line per thread), and <code>ps -eLf | grep &lt;yourID&gt;</code> restricts it to yours. The hello program below shows two: the main thread running <code>main()</code> and the new thread running <code>threadF()</code>. (The simulator's <code>ps</code> only knows shell processes, so you cannot try this here.)`),
      H("The POSIX threads API"),
      P(`POSIX is the Portable Operating System Interface. Threads live in <code>pthread.h</code>. Anything that is not part of the C standard library must be linked with <code>-l</code>, so threaded programs are compiled with <code>gcc -o hello hello.c -lpthread</code>.`),
      CODE(HELLO),
      NOTE(`<b>Correction:</b> the notes' version of this program calls <code>pthread_join(mu_thread, NULL)</code> (a typo for <code>my_thread</code>) and prints without a newline. Both are fixed above, and the 60 second sleep is shortened because it only exists to give you time to run <code>ps</code>.`),
      CODE(C`
int pthread_create(pthread_t *tid,                  // out: the thread ID
                   const pthread_attr_t *attr,      // thread attributes, NULL for defaults
                   void *(*start_routine)(void *),  // function the thread runs
                   void *arg);                      // one argument for it
`),
      LIST([
        `The main thread calls <code>pthread_join()</code> to wait for <code>my_thread</code>. The call returns after that thread has terminated, very much like <code>wait()</code> for processes. While it waits, the main thread is <b>blocked</b>.`,
        `Which thread runs first is unknown. They have equal priority at the OS level. You can influence the order with synchronisation, never assume it.`,
        `On multicore machines threads run truly in parallel. If there are more threads than cores, the OS multiplexes them.`,
        `The start routine takes one <code>void *</code> and returns one <code>void *</code>. To pass several values, pass a pointer to a struct. A small integer can be passed by casting through <code>long</code>, as in the missions. <code>pthread_join(tid, &amp;ret)</code> delivers the returned pointer into <code>ret</code>.`,
        `Other calls you will meet: <code>pthread_self()</code> (my own ID), <code>pthread_detach()</code> (nobody will join this thread, its resources are freed when it ends) and <code>pthread_cancel()</code>.`,
      ]),
      H("Thread termination"),
      LIST([
        `A thread can return from its start routine.`,
        `A thread can call <code>pthread_exit()</code>, which ends only that thread.`,
        `A thread can be cancelled by another thread.`,
      ]),
      NOTE(`<code>exit()</code> terminates the whole program, including every thread. When <code>main()</code> returns, all threads are terminated too. If <code>main</code> should leave but let the others finish, it calls <code>pthread_exit()</code> (the barrier example in the notes ends <code>main</code> that way).`),
      WARN(`Terminating a thread does not free memory the thread allocated with <code>malloc</code> and does not close files it opened. Also, a pointer to memory that lives on the thread's own stack is lost once the thread is joined and its stack destroyed. Keep the pointer somewhere longer lived (a global, or a value returned through <code>pthread_join</code>) so that another thread can <code>free</code> it.`),
      NOTE(`Race conditions appear as soon as several threads read and write shared data: the final result depends on the relative timing of their execution. That is the subject of the next lesson. The cure is to serialise access to the shared memory with a mutex.`),
      QUIZ("t1-q1", "A program creates a thread with pthread_create and the thread runs a long loop. main then returns without calling pthread_join. What happens?",
        ["The process waits for the thread because it is still running.", "The thread is killed when main returns, so the loop may never finish.", "The thread becomes a zombie until the shell reaps it.", "The program refuses to compile without pthread_join."], 1,
        `Returning from <code>main</code> is the same as calling <code>exit</code>: the whole process ends, including every thread. Use <code>pthread_join</code> or end <code>main</code> with <code>pthread_exit</code>.`),
      QUIZ("t1-q2", "Which of these is NOT shared between the threads of one process?",
        ["Global variables", "The heap", "The stack", "The code"], 2,
        `Each thread has its own stack, registers and program counter. Globals, heap and code belong to the process and are shared.`),
    ],
  });

  // =================================================================== t2
  add({
    id: "t2", slug: "mutex", title: "Race conditions and mutexes", ref: "Lecture 10",
    brief: [
      P(`Two threads executing <code>counter = counter + 1</code> are not safe. The statement is really three steps: load the value, add one, store it back. If both threads load the same value, both store the same result and one increment is lost. This is a <b>race condition</b>: the result depends on the relative timing of the threads.`),
      DIAGRAM("race-timeline"),
      P(`The code that reads and writes the shared data is the <b>critical section</b>. A <b>mutex</b> (mutual exclusion lock) lets one thread at a time into it. The mutex must be visible to every thread, so make it a global, or put it inside the shared structure.`),
      CODE(C`
pthread_mutex_t counter_lock = PTHREAD_MUTEX_INITIALIZER;

pthread_mutex_lock(&counter_lock);
counter++;                      // critical section
pthread_mutex_unlock(&counter_lock);
`),
      P(`The simulator can switch threads at random points when a program runs in <i>preemptive</i> mode, so a race shows up for some seeds. The missions run your program for many seeds, and a correct program must be right for all of them.`),
    ],
    missions: [
      {
        id: "race", title: "Write a program that loses updates",
        text: `Write <code>race.c</code>: four threads each run <code>counter = counter + 1</code> 5000 times on a global <code>long counter</code> with no lock. After joining, print <code>counter = N</code>. The checker runs it under 20 random schedules and expects at least one wrong (but non-zero) total.`,
        files: {
          "race.c": C`#include <stdio.h>
#include <pthread.h>

long counter = 0;

int main(void) {
    /* TODO: start 4 threads, each doing counter = counter + 1 five thousand times, then join them */
    printf("counter = %ld\n", counter);
    return 0;
}
`,
        },
        hint: `Total expected if nothing is lost: 20000. Do not use any mutex here, the point is to see the damage.`,
        check: (sh, w) => {
          const s = code(w, "race.c");
          if (!/pthread_create/.test(s) || /pthread_mutex_lock|sem_wait/.test(s)) return false;
          const vals = [];
          for (let seed = 1; seed <= 20; seed++) {
            const r = R(w, "race.c", { threadSchedule: "preemptive", seed });
            const m = /^counter = (\d+)$/m.exec(r.out);
            if (!m || r.status !== 0) return false;
            vals.push(+m[1]);
          }
          return vals.some(v => v > 0 && v < 20000) && vals.every(v => v <= 20000);
        },
        solution: {
          files: {
            "race.c": C`#include <stdio.h>
#include <pthread.h>

#define THREADS 4
#define ITER 5000

long counter = 0;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < ITER; l++) {
        counter = counter + 1;
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    int i;
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, thread_function, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    printf("counter = %ld\n", counter);
    return 0;
}
`,
          },
        },
      },
      {
        id: "lock", title: "Fix the race with a mutex",
        text: `<code>lock.c</code> has a mutex declared but not used. Protect the increment so the program prints <code>counter = 12000</code> under every schedule.`,
        files: {
          "lock.c": C`#include <stdio.h>
#include <pthread.h>

#define THREADS 3
#define ITER 4000

long counter = 0;
pthread_mutex_t counter_lock = PTHREAD_MUTEX_INITIALIZER;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < ITER; l++) {
        counter = counter + 1;
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    int i;
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, thread_function, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    printf("counter = %ld\n", counter);
    return 0;
}
`,
        },
        check: (sh, w) => {
          const s = code(w, "lock.c");
          if (!/pthread_mutex_lock/.test(s) || !/pthread_mutex_unlock/.test(s)) return false;
          return allExact(sweep(w, "lock.c", undefined, 20), "counter = 12000\n");
        },
        solution: {
          files: {
            "lock.c": C`#include <stdio.h>
#include <pthread.h>

#define THREADS 3
#define ITER 4000

long counter = 0;
pthread_mutex_t counter_lock = PTHREAD_MUTEX_INITIALIZER;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < ITER; l++) {
        pthread_mutex_lock(&counter_lock);
        counter = counter + 1;
        pthread_mutex_unlock(&counter_lock);
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    int i;
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, thread_function, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    printf("counter = %ld\n", counter);
    return 0;
}
`,
          },
        },
      },
      {
        id: "localmutex", title: "Fix the lock in the wrong place",
        text: `The author of <code>localmutex.c</code> did lock and unlock, but the program still loses updates. Find out why and fix it so the total is always 12000.`,
        files: {
          "localmutex.c": C`#include <stdio.h>
#include <pthread.h>

#define THREADS 3
#define ITER 4000

long counter = 0;

void *thread_function(void *arg) {
    pthread_mutex_t counter_lock = PTHREAD_MUTEX_INITIALIZER;
    long l;
    for (l = 0; l < ITER; l++) {
        pthread_mutex_lock(&counter_lock);
        counter = counter + 1;
        pthread_mutex_unlock(&counter_lock);
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    int i;
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, thread_function, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    printf("counter = %ld\n", counter);
    return 0;
}
`,
        },
        hint: `Each thread has its own stack, so each thread locked its own private mutex. A lock only works if all threads use the same one.`,
        check: (sh, w) => {
          const s = code(w, "localmutex.c");
          const body = /thread_function\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/.exec(s);
          if (!body || /pthread_mutex_t/.test(body[1])) return false;
          if (!/pthread_mutex_lock/.test(s)) return false;
          return allExact(sweep(w, "localmutex.c", undefined, 20), "counter = 12000\n");
        },
        solution: {
          files: {
            "localmutex.c": C`#include <stdio.h>
#include <pthread.h>

#define THREADS 3
#define ITER 4000

long counter = 0;
pthread_mutex_t counter_lock = PTHREAD_MUTEX_INITIALIZER;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < ITER; l++) {
        pthread_mutex_lock(&counter_lock);
        counter = counter + 1;
        pthread_mutex_unlock(&counter_lock);
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    int i;
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, thread_function, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    printf("counter = %ld\n", counter);
    return 0;
}
`,
          },
        },
      },
      {
        id: "trylock", title: "Do not block: pthread_mutex_trylock",
        text: `In <code>trylock.c</code> <code>main</code> holds the lock while thread 1 runs, so thread 1 blocks forever. Change the thread to use <code>pthread_mutex_trylock</code>: if it fails, print <code>tN: unsuccessful attempt to acquire lock</code>, otherwise print <code>tN: in the critical section</code> and unlock. Expected output: the unsuccessful line for t1, then the critical-section line for t2.`,
        files: {
          "trylock.c": C`#include <stdio.h>
#include <pthread.h>

pthread_mutex_t mylock = PTHREAD_MUTEX_INITIALIZER;

void *thread_function(void *arg) {
    long id = (long)arg;
    pthread_mutex_lock(&mylock);
    printf("t%ld: in the critical section\n", id);
    pthread_mutex_unlock(&mylock);
    return NULL;
}

int main(void) {
    pthread_t t;
    pthread_mutex_lock(&mylock);
    pthread_create(&t, NULL, thread_function, (void *)1L);
    pthread_join(t, NULL);
    pthread_mutex_unlock(&mylock);
    pthread_create(&t, NULL, thread_function, (void *)2L);
    pthread_join(t, NULL);
    return 0;
}
`,
        },
        hint: `<code>pthread_mutex_trylock</code> returns 0 when it got the lock and non-zero when someone else holds it. Only unlock if you got it.`,
        check: (sh, w) => {
          if (!/pthread_mutex_trylock/.test(code(w, "trylock.c"))) return false;
          return allExact(sweep(w, "trylock.c", undefined, 3), "t1: unsuccessful attempt to acquire lock\nt2: in the critical section\n");
        },
        solution: {
          files: {
            "trylock.c": C`#include <stdio.h>
#include <pthread.h>

pthread_mutex_t mylock = PTHREAD_MUTEX_INITIALIZER;

void *thread_function(void *arg) {
    long id = (long)arg;
    if (pthread_mutex_trylock(&mylock) != 0) {
        printf("t%ld: unsuccessful attempt to acquire lock\n", id);
    } else {
        printf("t%ld: in the critical section\n", id);
        pthread_mutex_unlock(&mylock);
    }
    return NULL;
}

int main(void) {
    pthread_t t;
    pthread_mutex_lock(&mylock);
    pthread_create(&t, NULL, thread_function, (void *)1L);
    pthread_join(t, NULL);
    pthread_mutex_unlock(&mylock);
    pthread_create(&t, NULL, thread_function, (void *)2L);
    pthread_join(t, NULL);
    return 0;
}
`,
          },
        },
      },
      {
        id: "nodes", title: "One mutex per list node",
        text: `<code>nodes.c</code> builds a linked list of three counters, and four threads increment every node 1000 times. Give each node its own mutex: initialise it with <code>pthread_mutex_init</code> when the node is created, and lock and unlock around each increment. Every node must finish with 4000 under all schedules.`,
        files: {
          "nodes.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define NODES 3
#define THREADS 4
#define ITER 1000

struct Node {
    pthread_mutex_t node_lock;
    int counter;
    struct Node *next;
};

struct Node *root = NULL;

struct Node *push(struct Node *head) {
    struct Node *n = malloc(sizeof(struct Node));
    n->counter = 0;
    n->next = head;
    /* TODO: initialise n->node_lock with pthread_mutex_init */
    return n;
}

void *worker(void *arg) {
    int i;
    struct Node *n;
    for (i = 0; i < ITER; i++) {
        for (n = root; n != NULL; n = n->next) {
            /* TODO: lock this node */
            n->counter = n->counter + 1;
            /* TODO: unlock this node */
        }
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    struct Node *n;
    int i;
    for (i = 0; i < NODES; i++) {
        root = push(root);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, worker, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    i = 0;
    for (n = root; n != NULL; n = n->next) {
        printf("node %d: %d\n", i++, n->counter);
    }
    while (root != NULL) {
        n = root->next;
        pthread_mutex_destroy(&root->node_lock);
        free(root);
        root = n;
    }
    return 0;
}
`,
        },
        hint: `<code>pthread_mutex_init(&n->node_lock, NULL);</code> and then <code>pthread_mutex_lock(&n->node_lock);</code> in the worker.`,
        check: (sh, w) => {
          const s = code(w, "nodes.c");
          if (!/pthread_mutex_init\s*\(/.test(s) || !/pthread_mutex_lock/.test(s)) return false;
          return allExact(sweep(w, "nodes.c", undefined, 15), "node 0: 4000\nnode 1: 4000\nnode 2: 4000\n");
        },
        solution: {
          files: {
            "nodes.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define NODES 3
#define THREADS 4
#define ITER 1000

struct Node {
    pthread_mutex_t node_lock;
    int counter;
    struct Node *next;
};

struct Node *root = NULL;

struct Node *push(struct Node *head) {
    struct Node *n = malloc(sizeof(struct Node));
    n->counter = 0;
    n->next = head;
    pthread_mutex_init(&n->node_lock, NULL);
    return n;
}

void *worker(void *arg) {
    int i;
    struct Node *n;
    for (i = 0; i < ITER; i++) {
        for (n = root; n != NULL; n = n->next) {
            pthread_mutex_lock(&n->node_lock);
            n->counter = n->counter + 1;
            pthread_mutex_unlock(&n->node_lock);
        }
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    struct Node *n;
    int i;
    for (i = 0; i < NODES; i++) {
        root = push(root);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, worker, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    i = 0;
    for (n = root; n != NULL; n = n->next) {
        printf("node %d: %d\n", i++, n->counter);
    }
    while (root != NULL) {
        n = root->next;
        pthread_mutex_destroy(&root->node_lock);
        free(root);
        root = n;
    }
    return 0;
}
`,
          },
        },
      },
    ],
    notes: [
      H("Why threads need a mutex"),
      P(`Threads share memory, so two of them can touch the same variable at the same time. A <b>race condition</b> is a situation in which multiple threads read and write a shared data item and the final result depends on the relative timing of their execution.`),
      P(`The lecture's example: two threads each run <code>counter = counter + 1</code> a billion times on a shared <code>long counter</code>. The expected total is twice that. If both threads read the value at the same moment they both add 1 to it, and when they write back one overwrites the result of the other. One increment is lost. The program then prints how many were lost, as a percentage of all accesses.`),
      CODE(C`
#define MAX 2
#define MAX_ITER 1000000000

long counter = 0;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < MAX_ITER; l++)
        counter = counter + 1;      // the critical section
}

/* main creates MAX threads, joins them, then prints:
   Expected counter value: MAX_ITER * MAX, observed counter value: counter
   You experienced (MAX_ITER*MAX - counter) race conditions,
   or 100 - 100 * counter / (MAX_ITER * MAX) percent of all accesses. */
`),
      P(`Here is one bad interleaving of <code>counter = counter + 1</code> (the compiler turns it into load, add, store):`),
      TABLE(["Step", "Thread A", "Thread B", "counter"], [
        ["1", "load counter (reads 5)", "", "5"],
        ["2", "", "load counter (reads 5)", "5"],
        ["3", "add 1 (register = 6)", "", "5"],
        ["4", "store 6", "", "6"],
        ["5", "", "add 1, store 6", "6"],
      ]),
      P(`Two increments were done, the counter went up by one. Even a statement as small as <code>i++</code> is a critical section that needs protecting.`),
      H("Mutexes"),
      P(`A <b>mutex</b> has two states, unlocked and locked (0 or 1). A thread calls <code>lock(m)</code> before the critical section. If the mutex is already locked, the thread waits. The pthread library keeps a queue of waiting threads and hands the mutex to the next one when the owner calls <code>unlock(m)</code>.`),
      DIAGRAM("mutex-timeline"),
      LIST([
        `Mutexes serialise code that could otherwise run in parallel. Use them only where needed and keep the critical section short, so you keep the benefit of parallelism.`,
        `Shared resources can be tiny. Treat even <code>i++</code> as something that needs a lock.`,
        `If the same variable is modified in two different places, all those places must use the <b>same</b> mutex. Different mutexes protect nothing from each other.`,
        `If a thread locks and forgets to unlock, every other thread that wants the lock waits forever.`,
        `Only the thread that owns a mutex may unlock it. Unlocking a mutex you do not own is undefined behaviour.`,
      ]),
      H("Creating the lock"),
      CODE(C`
long long counter = 0;
pthread_mutex_t counter_lock = PTHREAD_MUTEX_INITIALIZER;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < MAX_ITER; l++) {
        pthread_mutex_lock(&counter_lock);
        counter++;                          // critical section
        pthread_mutex_unlock(&counter_lock);
    }
    return NULL;
}
`),
      NOTE(`<b>Correction:</b> the notes say the lock has to be global "or made in a place where the memory is shared". The rule is that every thread must lock the <i>same</i> mutex object. A global works. A local variable inside the thread function does not, because each thread gets its own copy on its own stack and so each locks a private lock, and the race stays. That is the bug in the <i>localmutex</i> mission. A mutex inside a heap structure that all threads reach, or a <code>static</code> local, would also be shared.`),
      NOTE(`<b>Correction:</b> a note in the lecture says a critical section is memory that "is accessed concurrently (only 1 thread at a time)". It means accessed <i>exclusively</i>: one thread at a time. Concurrent access is exactly the problem the mutex removes.`),
      H("pthread_mutex_trylock"),
      P(`If a thread should not block at a mutex, use <code>pthread_mutex_trylock()</code>. If the lock is free the caller acquires it. If not, the call returns at once with a non-zero value instead of joining the waiting queue. The return value tells you which case happened.`),
      CODE(C`
pthread_mutex_t mylock = PTHREAD_MUTEX_INITIALIZER;

void *thread_function(void *arg) {
    if (0 != pthread_mutex_trylock(&mylock)) {
        printf("Unsuccessful attempt to acquire lock\n");
    } else {
        // critical section goes here
        pthread_mutex_unlock(&mylock);
    }
}
`),
      H("Dynamic creation of mutexes"),
      P(`For a mutex that lives inside a malloc'ed structure you cannot use <code>PTHREAD_MUTEX_INITIALIZER</code> in the declaration. Call <code>pthread_mutex_init(&amp;mutex, NULL)</code> after allocating, and <code>pthread_mutex_destroy</code> before freeing. The lecture's example is a linked list in which each node is a counter with its own lock, so threads working on different nodes never wait for each other.`),
      CODE(C`
struct Node {
    pthread_mutex_t node_lock;   // mutex to lock this list node
    int counter;                 // data in this node
    struct Node *next;           // next node in the list
};

struct Node *root = NULL;
root = malloc(sizeof(struct Node));      // create the node
root->counter = 0;                       // set data to 0
root->next = NULL;                       // next is NULL
pthread_mutex_init(&root->node_lock, NULL);   // init the mutex
`),
      P(`Beyond mutexes the engine also provides atomic operations, which make a single read-modify-write indivisible without an explicit lock. They suit a simple counter, while a mutex covers a longer critical section.`),
      QUIZ("t2-q1", "Two threads each do counter++ 1000 times on a shared int with no lock. The final value can be:",
        ["Exactly 2000 always, because ++ is one instruction.", "Anything from 1000 to 2000, depending on the interleaving.", "Always 1000, because the second thread overwrites the first.", "Always 2000, but only on a single-core machine."], 1,
        `<code>counter++</code> is load, add, store. If both threads interleave their loads and stores, increments are lost. The result is at least 1000 and at most 2000.`),
      QUIZ("t2-q2", "Why does this not fix the race?",
        ["A mutex cannot protect a long variable.", "Each thread locks its own private mutex, so they never exclude each other.", "pthread_mutex_unlock must come before lock.", "PTHREAD_MUTEX_INITIALIZER only works in main."], 1,
        `The mutex is a local variable, so it lives on each thread's own stack. Different threads lock different mutexes. All threads need to lock the same one.`,
        C`void *f(void *arg) {
    pthread_mutex_t m = PTHREAD_MUTEX_INITIALIZER;
    pthread_mutex_lock(&m);
    counter++;
    pthread_mutex_unlock(&m);
    return NULL;
}`),
    ],
  });

  // =================================================================== t3
  const ABBA = C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

pthread_mutex_t A = PTHREAD_MUTEX_INITIALIZER;
pthread_mutex_t B = PTHREAD_MUTEX_INITIALIZER;

void *t1(void *arg) {
    pthread_mutex_lock(&A);
    usleep(1000);
    pthread_mutex_lock(&B);
    printf("t1 done\n");
    pthread_mutex_unlock(&B);
    pthread_mutex_unlock(&A);
    return NULL;
}

void *t2(void *arg) {
    pthread_mutex_lock(&B);
    usleep(1000);
    pthread_mutex_lock(&A);
    printf("t2 done\n");
    pthread_mutex_unlock(&A);
    pthread_mutex_unlock(&B);
    return NULL;
}

int main(void) {
    pthread_t x, y;
    pthread_create(&x, NULL, t1, NULL);
    pthread_create(&y, NULL, t2, NULL);
    pthread_join(x, NULL);
    pthread_join(y, NULL);
    return 0;
}
`;
  const finished2 = r => r.status === 0 && lines(r).slice().sort().join("|") === "t1 done|t2 done";

  add({
    id: "t3", slug: "deadlock", title: "Deadlocks", ref: "Lecture 10",
    brief: [
      P(`A <b>deadlock</b> is a state where every thread is waiting for a resource that another waiting thread holds, so no one can ever make progress. The simplest one is a thread that locks the same mutex twice. The classic one is <b>ABBA</b>: thread 1 locks A then B while thread 2 locks B then A.`),
      DIAGRAM("deadlock-graph"),
      P(`The cure is a <b>locking hierarchy</b>: every thread acquires multiple mutexes in the same global order. The simulator detects a total deadlock and reports it with exit status 124.`),
      CODE(C`
/* every thread, always: A before B */
pthread_mutex_lock(&A);
pthread_mutex_lock(&B);
/* ... */
pthread_mutex_unlock(&B);
pthread_mutex_unlock(&A);
`),
    ],
    missions: [
      {
        id: "hang", title: "Watch a deadlock happen",
        text: `Compile <code>hang.c</code> and run it. The program locks one mutex twice and the simulator reports that it can never finish. Read the message and note the exit status (<code>echo $?</code>).`,
        files: {
          "hang.c": C`#include <stdio.h>
#include <pthread.h>

int main(void) {
    pthread_mutex_t m = PTHREAD_MUTEX_INITIALIZER;
    printf("locking once\n");
    pthread_mutex_lock(&m);
    printf("locking twice\n");
    pthread_mutex_lock(&m);
    printf("never printed\n");
    return 0;
}
`,
        },
        hint: `<code>gcc -o hang hang.c -lpthread &amp;&amp; ./hang</code>`,
        check: (sh, w) => w.ran(/\.\/hang\b/, h => h.status === 124 || /deadlock/.test(h.out)),
        solution: { cmds: ["gcc -o hang hang.c -lpthread", "./hang"] },
      },
      {
        id: "selfdl", title: "Fix a self-deadlock",
        text: `In <code>selfdl.c</code> <code>add_twice</code> locks the mutex and then calls <code>add</code>, which locks it again. Two threads call it, and the total must come out as 40. Fix it without removing locking from <code>add</code>.`,
        files: {
          "selfdl.c": C`#include <stdio.h>
#include <pthread.h>

long total = 0;
pthread_mutex_t m = PTHREAD_MUTEX_INITIALIZER;

void add(long x) {
    pthread_mutex_lock(&m);
    total = total + x;
    pthread_mutex_unlock(&m);
}

void add_twice(long x) {
    pthread_mutex_lock(&m);
    add(x);
    add(x);
    pthread_mutex_unlock(&m);
}

void *worker(void *arg) {
    add_twice(10);
    return NULL;
}

int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, worker, NULL);
    pthread_create(&b, NULL, worker, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("total = %ld\n", total);
    return 0;
}
`,
        },
        hint: `Never double-acquire a lock. Either let <code>add_twice</code> rely on the locking inside <code>add</code>, or give it an inner version that expects the lock to be held already.`,
        check: (sh, w) => /pthread_mutex_lock/.test(code(w, "selfdl.c")) && allExact(sweep(w, "selfdl.c", undefined, 6), "total = 40\n"),
        solution: {
          files: {
            "selfdl.c": C`#include <stdio.h>
#include <pthread.h>

long total = 0;
pthread_mutex_t m = PTHREAD_MUTEX_INITIALIZER;

void add(long x) {
    pthread_mutex_lock(&m);
    total = total + x;
    pthread_mutex_unlock(&m);
}

void add_twice(long x) {
    add(x);
    add(x);
}

void *worker(void *arg) {
    add_twice(10);
    return NULL;
}

int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, worker, NULL);
    pthread_create(&b, NULL, worker, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("total = %ld\n", total);
    return 0;
}
`,
          },
        },
      },
      {
        id: "abba", title: "Break the ABBA deadlock with lock ordering",
        text: `<code>abba.c</code> deadlocks: <code>t1</code> takes A then B, <code>t2</code> takes B then A. Change the code so it prints both <code>t1 done</code> and <code>t2 done</code> under every schedule. Keep both mutexes and the sleeps.`,
        files: { "abba.c": ABBA },
        hint: `Pick one global order (A before B) and make both threads follow it.`,
        check: (sh, w) => {
          const s = code(w, "abba.c");
          if (count(s, /pthread_mutex_lock/g) < 4 || !/usleep/.test(s)) return false;
          return sweep(w, "abba.c", undefined, 10).every(finished2);
        },
        solution: {
          files: {
            "abba.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

pthread_mutex_t A = PTHREAD_MUTEX_INITIALIZER;
pthread_mutex_t B = PTHREAD_MUTEX_INITIALIZER;

void *t1(void *arg) {
    pthread_mutex_lock(&A);
    usleep(1000);
    pthread_mutex_lock(&B);
    printf("t1 done\n");
    pthread_mutex_unlock(&B);
    pthread_mutex_unlock(&A);
    return NULL;
}

void *t2(void *arg) {
    pthread_mutex_lock(&A);
    usleep(1000);
    pthread_mutex_lock(&B);
    printf("t2 done\n");
    pthread_mutex_unlock(&B);
    pthread_mutex_unlock(&A);
    return NULL;
}

int main(void) {
    pthread_t x, y;
    pthread_create(&x, NULL, t1, NULL);
    pthread_create(&y, NULL, t2, NULL);
    pthread_join(x, NULL);
    pthread_join(y, NULL);
    return 0;
}
`,
          },
        },
      },
      {
        id: "dining", title: "Dining philosophers with a locking hierarchy",
        text: `In <code>dining.c</code> five philosophers each pick up chopstick <code>m[i]</code> and then <code>m[(i+1)%5]</code>, and the program deadlocks. Fix it with a locking hierarchy (always lock the lower numbered chopstick first). Every philosopher must eat 3 times and the program must print <code>all done</code>.`,
        files: {
          "dining.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

#define MAX 5
#define ROUNDS 3

pthread_t thr[MAX];
pthread_mutex_t m[MAX];

void *tfunc(void *arg) {
    long i = (long)arg;
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        pthread_mutex_lock(&m[i]);
        usleep(100);
        pthread_mutex_lock(&m[(i + 1) % MAX]);
        printf("Philosopher %ld is eating (round %d)\n", i, r);
        pthread_mutex_unlock(&m[i]);
        pthread_mutex_unlock(&m[(i + 1) % MAX]);
    }
    return NULL;
}

int main(void) {
    long i;
    for (i = 0; i < MAX; i++) {
        pthread_mutex_init(&m[i], NULL);
    }
    for (i = 0; i < MAX; i++) {
        pthread_create(&thr[i], NULL, tfunc, (void *)i);
    }
    for (i = 0; i < MAX; i++) {
        pthread_join(thr[i], NULL);
    }
    printf("all done\n");
    return 0;
}
`,
        },
        hint: `Philosopher 4 is the odd one out: it needs chopsticks 4 and 0, and must take 0 first.`,
        check: (sh, w) => sweep(w, "dining.c", undefined, 6).every(r => {
          if (r.status !== 0 || !/^all done$/m.test(r.out)) return false;
          for (let i = 0; i < 5; i++) if (count(r.out, new RegExp("Philosopher " + i + " is eating", "g")) !== 3) return false;
          return true;
        }),
        solution: {
          files: {
            "dining.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

#define MAX 5
#define ROUNDS 3

pthread_t thr[MAX];
pthread_mutex_t m[MAX];

void *tfunc(void *arg) {
    long i = (long)arg;
    long j = (i + 1) % MAX;
    long first = i < j ? i : j;
    long second = i < j ? j : i;
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        pthread_mutex_lock(&m[first]);
        usleep(100);
        pthread_mutex_lock(&m[second]);
        printf("Philosopher %ld is eating (round %d)\n", i, r);
        pthread_mutex_unlock(&m[i]);
        pthread_mutex_unlock(&m[j]);
    }
    return NULL;
}

int main(void) {
    long i;
    for (i = 0; i < MAX; i++) {
        pthread_mutex_init(&m[i], NULL);
    }
    for (i = 0; i < MAX; i++) {
        pthread_create(&thr[i], NULL, tfunc, (void *)i);
    }
    for (i = 0; i < MAX; i++) {
        pthread_join(thr[i], NULL);
    }
    printf("all done\n");
    return 0;
}
`,
          },
        },
      },
      {
        id: "backoff", title: "Break hold-and-wait with trylock",
        text: `Another way out of a deadlock is to give up what you hold. In <code>backoff.c</code> keep <code>t1</code> as it is, but rewrite <code>t2</code> so that after taking B it only <i>tries</i> to take A with <code>pthread_mutex_trylock</code>. If that fails, release B, sleep a moment (<code>usleep(500)</code>) and start again. Both threads must finish.`,
        files: {
          "backoff.c": ABBA.replace(/t1 done/, "t1 done"),
        },
        hint: `Wrap t2's body in <code>for (;;) { ... }</code>, <code>break</code> out when trylock returns 0, and unlock B before retrying.`,
        check: (sh, w) => {
          const s = code(w, "backoff.c");
          if (!/pthread_mutex_trylock/.test(s)) return false;
          return sweep(w, "backoff.c", undefined, 10).every(finished2);
        },
        solution: {
          files: {
            "backoff.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

pthread_mutex_t A = PTHREAD_MUTEX_INITIALIZER;
pthread_mutex_t B = PTHREAD_MUTEX_INITIALIZER;

void *t1(void *arg) {
    pthread_mutex_lock(&A);
    usleep(1000);
    pthread_mutex_lock(&B);
    printf("t1 done\n");
    pthread_mutex_unlock(&B);
    pthread_mutex_unlock(&A);
    return NULL;
}

void *t2(void *arg) {
    for (;;) {
        pthread_mutex_lock(&B);
        usleep(1000);
        if (pthread_mutex_trylock(&A) == 0) {
            break;
        }
        pthread_mutex_unlock(&B);
        usleep(500);
    }
    printf("t2 done\n");
    pthread_mutex_unlock(&A);
    pthread_mutex_unlock(&B);
    return NULL;
}

int main(void) {
    pthread_t x, y;
    pthread_create(&x, NULL, t1, NULL);
    pthread_create(&y, NULL, t2, NULL);
    pthread_join(x, NULL);
    pthread_join(y, NULL);
    return 0;
}
`,
          },
        },
      },
    ],
    notes: [
      H("What a deadlock is"),
      P(`A <b>deadlock</b> involves one or more threads and one or more resources (for example mutexes). Each thread is waiting for one of the resources, but all the resources are already held, so the system locks up and no more progress is possible.`),
      H("Examples"),
      LIST([
        `<b>Self-deadlock.</b> One thread T1 calls <code>lock(m)</code> twice in a row. The first call takes the mutex (0 to 1). The second waits because it is already 1, and it can never be released because the only thread that could release it is the one waiting. Often this happens indirectly: a function holding a lock calls another function that locks the same mutex.`,
        `<b>ABBA deadlock.</b> Two threads and two mutexes A and B. One thread locks A then B, the other locks B then A. Each can end up holding one and waiting for the other. <b>Multiple mutexes must always be obtained in the same order.</b>`,
        `<b>The dining philosophers.</b> Five philosophers sit round a table with one chopstick between each pair. To eat, each needs both neighbouring chopsticks.`,
      ]),
      DIAGRAM("deadlock-graph"),
      H("The four necessary conditions"),
      P(`A deadlock can only happen if all four hold at once. Remove any one and it cannot.`),
      TABLE(["Condition", "Meaning"], [
        ["Mutual exclusion", "a resource can be assigned to at most one thread"],
        ["Hold and wait", "threads hold some resources while requesting others"],
        ["No preemption", "a resource can only be released by the thread that holds it"],
        ["Circular wait", "a cycle exists in which each thread waits for a resource held by the next thread"],
      ]),
      H("The dining philosophers' deadlock"),
      P(`The first solution does not use a locking hierarchy. Philosopher <code>i</code> picks up chopstick <code>i</code> and then chopstick <code>(i+1) % MAX</code>:`),
      CODE(C`
#define MAX 5
pthread_t thr[MAX];
pthread_mutex_t m[MAX];

void *tfunc(void *arg) {
    long i = (long)arg;                  // thread id: 0..4
    for (;;) {
        pthread_mutex_lock(&m[i]);
        pthread_mutex_lock(&m[(i + 1) % MAX]);
        printf("Philosopher %ld is eating...\n", i);
        pthread_mutex_unlock(&m[i]);
        pthread_mutex_unlock(&m[(i + 1) % MAX]);
    }
}
`),
      P(`Philosophers 0 to 3 lock in the order m[0], m[1], m[2], m[3], m[4]. Philosopher 4 locks m[4] then m[0], which closes the circle. With MAX = 2 the problem is easy to see: P0 takes chopstick 0 and waits for chopstick 1, while P1 takes chopstick 1 and waits for chopstick 0.`),
      H("Prevention"),
      LIST([
        `<b>Ordering of mutex acquisition is vital.</b> Always obtain mutexes in the same order, A, then B, then C, and so on up to Z. This is called a <b>locking hierarchy</b>.`,
        `For the philosophers: pick up the chopstick with the smaller index first, then the higher one. Philosopher 4 therefore takes m[0] then m[4]. It is the same hierarchy for everyone that solves it.`,
        `Do not double-acquire the same lock.`,
        `Complexity in a locking scheme invites deadlocks: design for simplicity.`,
        `Ask whether the code always finishes. If <i>foo</i> never happens, will <i>bar</i> wait forever? This is <b>starvation</b>.`,
        `The order of <i>unlock</i> operations is immaterial. Only the order of locking matters.`,
      ]),
      CODE(C`
for (;;) {
    if (i < ((i + 1) % MAX)) {
        pthread_mutex_lock(&mtx[i]);
        pthread_mutex_lock(&mtx[(i + 1) % MAX]);
    } else {
        pthread_mutex_lock(&mtx[(i + 1) % MAX]);
        pthread_mutex_lock(&mtx[i]);
    }
    printf("Philosopher %d is eating...\n", i);
    pthread_mutex_unlock(&mtx[i]);
    pthread_mutex_unlock(&mtx[(i + 1) % MAX]);
}
`),
      P(`A less effective fix is to lock the whole table with one big lock (<code>biglock</code>) so only one philosopher eats at a time. It works, but all the others block on the biglock. We say there is <b>contention</b> for it. A highly contended lock serialises the activities, becomes a bottleneck and limits <b>scalability</b>: adding cores does not help because all threads queue up for the one lock.`),
      H("Backing off"),
      P(`Another way to avoid deadlock is to break hold-and-wait. Take the first lock, then use <code>pthread_mutex_trylock</code> for the next. If it fails, release what you hold, wait briefly and try again (the <i>backoff</i> mission). Beware: if every thread backs off at the same moment and retries in lockstep, nobody progresses. That is a <b>livelock</b>, covered in the semaphore lesson.`),
      NOTE(`When the simulator finds that every process is blocked forever it prints <code>[deadlock: every process is blocked forever]</code> and exits with status 124. A real machine would simply hang.`),
      QUIZ("t3-q1", "Which one of the four necessary conditions does a locking hierarchy remove?",
        ["Mutual exclusion", "Hold and wait", "No preemption", "Circular wait"], 3,
        `If every thread acquires locks in the same global order, a cycle of waiting threads cannot form, so there is no circular wait.`),
      QUIZ("t3-q2", "Thread 1 locks A then B. Thread 2 locks A then B too but unlocks A before B. Can they deadlock?",
        ["Yes, because the unlock order is wrong.", "No, only the lock order matters and it is the same.", "Yes, because both threads use two mutexes.", "Only if there are more than two threads."], 1,
        `Unlock order is immaterial. The lock order is identical in both threads, so no cycle can form.`),
    ],
  });

  // =================================================================== t4
  const SEMHEAD = C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>
#include <semaphore.h>
`;
  const mainThree = (inits) => C`
int main(void) {
    pthread_t t[3];
` + inits + C`    pthread_create(&t[0], NULL, T1, NULL);
    pthread_create(&t[1], NULL, T2, NULL);
    pthread_create(&t[2], NULL, T3, NULL);
    pthread_join(t[0], NULL);
    pthread_join(t[1], NULL);
    pthread_join(t[2], NULL);
    return 0;
}
`;
  const task = (name, delay, pre, post) => C`
void *${name}(void *arg) {
${pre}    usleep(${delay});
    printf("${name} done\n");
${post}    return NULL;
}
`;
  const CHAIN_START = SEMHEAD + C`
sem_t a, b;
` + task("T1", 3000, "", "") + task("T2", 2000, "", "") + task("T3", 1000, "", "") + mainThree(C`    sem_init(&a, 0, 0);
    sem_init(&b, 0, 0);
`);
  const CHAIN_SOL = SEMHEAD + C`
sem_t a, b;
` + task("T1", 3000, "", "    sem_post(&a);\n") + task("T2", 2000, "    sem_wait(&a);\n", "    sem_post(&b);\n") + task("T3", 1000, "    sem_wait(&b);\n", "") + mainThree(C`    sem_init(&a, 0, 0);
    sem_init(&b, 0, 0);
`);
  const FANIN_START = SEMHEAD + C`
sem_t a, b;
` + task("T1", 2000, "", "") + task("T2", 1000, "", "") + task("T3", 0, "", "") + mainThree(C`    sem_init(&a, 0, 0);
    sem_init(&b, 0, 0);
`);
  const FANIN_SOL = SEMHEAD + C`
sem_t a, b;
` + task("T1", 2000, "", "    sem_post(&a);\n") + task("T2", 1000, "", "    sem_post(&b);\n") + task("T3", 0, "    sem_wait(&a);\n    sem_wait(&b);\n", "") + mainThree(C`    sem_init(&a, 0, 0);
    sem_init(&b, 0, 0);
`);
  const FANOUT_START = SEMHEAD + C`
sem_t a;
` + task("T1", 2000, "", "") + task("T2", 0, "", "") + task("T3", 0, "", "") + mainThree(C`    sem_init(&a, 0, 0);
`);
  const FANOUT_SOL = SEMHEAD + C`
sem_t a;
` + task("T1", 2000, "", "    sem_post(&a);\n    sem_post(&a);\n") + task("T2", 0, "    sem_wait(&a);\n", "") + task("T3", 0, "    sem_wait(&a);\n", "") + mainThree(C`    sem_init(&a, 0, 0);
`);

  add({
    id: "t4", slug: "semaphores", title: "Semaphores and dependencies", ref: "Lecture 11",
    brief: [
      P(`A <b>semaphore</b> is a non-negative integer with two atomic operations. <code>sem_wait</code> blocks while the value is 0, then decrements it. <code>sem_post</code> increments it and never blocks. Unlike a mutex, a semaphore has no owner and can start at any value, including 0.`),
      DIAGRAM("semaphore-dependency"),
      P(`That makes semaphores ideal for <b>task-dependency graphs</b>. For every arrow in the graph create a semaphore starting at 0. The task at the head of the arrow calls <code>sem_wait</code> before its logic. The task at the tail calls <code>sem_post</code> after its logic.`),
      CODE(C`
sem_t a, b;                      // T1 -a-> T2 -b-> T3
sem_init(&a, 0, 0);  sem_init(&b, 0, 0);

T1: /* logic */            sem_post(&a);
T2: sem_wait(&a);  /* logic */   sem_post(&b);
T3: sem_wait(&b);  /* logic */
`),
    ],
    missions: [
      {
        id: "chain", title: "Chain: T1 then T2 then T3",
        text: `In <code>chain.c</code> the three tasks finish in the reverse order, because T1 is the slowest. Use the semaphores <code>a</code> and <code>b</code> so the output is always <code>T1 done</code>, <code>T2 done</code>, <code>T3 done</code>.`,
        files: { "chain.c": CHAIN_START },
        hint: `T1 posts a. T2 waits for a, and posts b. T3 waits for b.`,
        check: (sh, w) => {
          const s = code(w, "chain.c");
          if (!/sem_wait/.test(s) || !/sem_post/.test(s)) return false;
          return allExact(sweep(w, "chain.c", undefined, 5), "T1 done\nT2 done\nT3 done\n");
        },
        solution: { files: { "chain.c": CHAIN_SOL } },
      },
      {
        id: "fanin", title: "Two tasks feed one (T1 and T2 into T3)",
        text: `In <code>fanin.c</code> task T3 must run after both T1 and T2. It currently runs first. Add the waits and posts so that <code>T3 done</code> is always the last line.`,
        files: { "fanin.c": FANIN_START },
        hint: `T3 calls <code>sem_wait</code> twice, once per incoming arrow (a and b).`,
        check: (sh, w) => {
          const s = code(w, "fanin.c");
          if (!/sem_wait/.test(s) || !/sem_post/.test(s)) return false;
          return sweep(w, "fanin.c", undefined, 5).every(r => {
            const l = lines(r);
            return r.status === 0 && l.length === 3 && l[2] === "T3 done" && l.includes("T1 done") && l.includes("T2 done");
          });
        },
        solution: { files: { "fanin.c": FANIN_SOL } },
      },
      {
        id: "fanout", title: "One task releases two (T1 to T2 and T3)",
        text: `In <code>fanout.c</code> T2 and T3 must both run after T1. Use a single semaphore <code>a</code> as in the notes: T1 posts it twice, and T2 and T3 each wait once. <code>T1 done</code> must be the first line.`,
        files: { "fanout.c": FANOUT_START },
        hint: `Two <code>sem_post(&amp;a)</code> calls in T1. Whichever of T2 and T3 wakes first, both get through.`,
        check: (sh, w) => {
          const s = code(w, "fanout.c");
          if (count(s, /sem_post/g) < 2 || count(s, /sem_wait/g) < 2) return false;
          return sweep(w, "fanout.c", undefined, 5).every(r => {
            const l = lines(r);
            return r.status === 0 && l.length === 3 && l[0] === "T1 done" && l.includes("T2 done") && l.includes("T3 done");
          });
        },
        solution: { files: { "fanout.c": FANOUT_SOL } },
      },
      {
        id: "pingpong", title: "Ping pong with two semaphores",
        text: `Make <code>pingpong.c</code> print <code>ping</code> and <code>pong</code> strictly alternating, five rounds, starting with ping. Choose the right initial values for the two semaphores.`,
        files: {
          "pingpong.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define ROUNDS 5

sem_t ping_s, pong_s;

void *T1(void *arg) {
    int i;
    for (i = 0; i < ROUNDS; i++) {
        /* TODO: wait for our turn */
        printf("ping\n");
        /* TODO: give the turn to T2 */
    }
    return NULL;
}

void *T2(void *arg) {
    int i;
    for (i = 0; i < ROUNDS; i++) {
        /* TODO: wait for our turn */
        printf("pong\n");
        /* TODO: give the turn to T1 */
    }
    return NULL;
}

int main(void) {
    pthread_t a, b;
    sem_init(&ping_s, 0, 0);
    sem_init(&pong_s, 0, 0);
    pthread_create(&a, NULL, T1, NULL);
    pthread_create(&b, NULL, T2, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    return 0;
}
`,
        },
        hint: `Whoever goes first needs a semaphore that starts at 1. The other starts at 0.`,
        check: (sh, w) => {
          const s = code(w, "pingpong.c");
          if (!/sem_wait/.test(s) || !/sem_post/.test(s)) return false;
          return allExact(sweep(w, "pingpong.c", undefined, 8), "ping\npong\n".repeat(5));
        },
        solution: {
          files: {
            "pingpong.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define ROUNDS 5

sem_t ping_s, pong_s;

void *T1(void *arg) {
    int i;
    for (i = 0; i < ROUNDS; i++) {
        sem_wait(&ping_s);
        printf("ping\n");
        sem_post(&pong_s);
    }
    return NULL;
}

void *T2(void *arg) {
    int i;
    for (i = 0; i < ROUNDS; i++) {
        sem_wait(&pong_s);
        printf("pong\n");
        sem_post(&ping_s);
    }
    return NULL;
}

int main(void) {
    pthread_t a, b;
    sem_init(&ping_s, 0, 1);
    sem_init(&pong_s, 0, 0);
    pthread_create(&a, NULL, T1, NULL);
    pthread_create(&b, NULL, T2, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    return 0;
}
`,
          },
        },
      },
      {
        id: "cycle", title: "A loop of three tasks (the c semaphore)",
        text: `<code>cycle.c</code> runs T1, T2 and T3 three times each. They must run in strict rotation: <code>T1 round 1</code>, <code>T2 round 1</code>, <code>T3 round 1</code>, then <code>T1 round 2</code>, and so on. This is the notes' loop variation: T1 first waits on <code>c</code>, which starts at 1, and T3 posts <code>c</code> at the end of each round.`,
        files: {
          "cycle.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define ROUNDS 3

sem_t a, b, c;

void *T1(void *arg) {
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        /* TODO */
        printf("T1 round %d\n", r);
        /* TODO */
    }
    return NULL;
}

void *T2(void *arg) {
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        /* TODO */
        printf("T2 round %d\n", r);
        /* TODO */
    }
    return NULL;
}

void *T3(void *arg) {
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        /* TODO */
        printf("T3 round %d\n", r);
        /* TODO */
    }
    return NULL;
}

int main(void) {
    pthread_t t[3];
    int i;
    sem_init(&a, 0, 0);
    sem_init(&b, 0, 0);
    sem_init(&c, 0, 0);
    pthread_create(&t[0], NULL, T1, NULL);
    pthread_create(&t[1], NULL, T2, NULL);
    pthread_create(&t[2], NULL, T3, NULL);
    for (i = 0; i < 3; i++) {
        pthread_join(t[i], NULL);
    }
    return 0;
}
`,
        },
        check: (sh, w) => {
          let e = "";
          for (let r = 1; r <= 3; r++) e += `T1 round ${r}\nT2 round ${r}\nT3 round ${r}\n`;
          return /sem_wait/.test(code(w, "cycle.c")) && allExact(sweep(w, "cycle.c", undefined, 8), e);
        },
        solution: {
          files: {
            "cycle.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define ROUNDS 3

sem_t a, b, c;

void *T1(void *arg) {
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        sem_wait(&c);
        printf("T1 round %d\n", r);
        sem_post(&a);
    }
    return NULL;
}

void *T2(void *arg) {
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        sem_wait(&a);
        printf("T2 round %d\n", r);
        sem_post(&b);
    }
    return NULL;
}

void *T3(void *arg) {
    int r;
    for (r = 1; r <= ROUNDS; r++) {
        sem_wait(&b);
        printf("T3 round %d\n", r);
        sem_post(&c);
    }
    return NULL;
}

int main(void) {
    pthread_t t[3];
    int i;
    sem_init(&a, 0, 0);
    sem_init(&b, 0, 0);
    sem_init(&c, 0, 1);
    pthread_create(&t[0], NULL, T1, NULL);
    pthread_create(&t[1], NULL, T2, NULL);
    pthread_create(&t[2], NULL, T3, NULL);
    for (i = 0; i < 3; i++) {
        pthread_join(t[i], NULL);
    }
    return 0;
}
`,
          },
        },
      },
      {
        id: "binsem", title: "A binary semaphore as a lock",
        text: `<code>binsem.c</code> has a racy counter and a semaphore called <code>lock</code> that is not doing its job. Use it as a lock instead of a mutex: initialise it to 1, and wrap the increment in <code>sem_wait</code> and <code>sem_post</code>. The total must be 12000 under all schedules.`,
        files: {
          "binsem.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define THREADS 3
#define ITER 4000

long counter = 0;
sem_t lock;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < ITER; l++) {
        counter = counter + 1;
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    int i;
    sem_init(&lock, 0, 0);
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, thread_function, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    printf("counter = %ld\n", counter);
    return 0;
}
`,
        },
        check: (sh, w) => {
          const s = code(w, "binsem.c");
          if (!/sem_init\s*\(\s*&\s*lock\s*,\s*0\s*,\s*1\s*\)/.test(s) || !/sem_wait/.test(s) || !/sem_post/.test(s) || /pthread_mutex/.test(s)) return false;
          return allExact(sweep(w, "binsem.c", undefined, 20), "counter = 12000\n");
        },
        solution: {
          files: {
            "binsem.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define THREADS 3
#define ITER 4000

long counter = 0;
sem_t lock;

void *thread_function(void *arg) {
    long l;
    for (l = 0; l < ITER; l++) {
        sem_wait(&lock);
        counter = counter + 1;
        sem_post(&lock);
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    int i;
    sem_init(&lock, 0, 1);
    for (i = 0; i < THREADS; i++) {
        pthread_create(&t[i], NULL, thread_function, NULL);
    }
    for (i = 0; i < THREADS; i++) {
        pthread_join(t[i], NULL);
    }
    printf("counter = %ld\n", counter);
    return 0;
}
`,
          },
        },
      },
    ],
    notes: [
      H("Semaphores"),
      P(`Semaphores are non-negative integer synchronisation variables. Two basic operations on a semaphore <code>s</code>:`),
      LIST([
        `<b>P(s)</b>, called <code>sem_wait</code>: while s is 0, wait; then decrement s. A thread waits until the value is greater than 0, then decrements it by 1 and continues.`,
        `<b>V(s)</b>, called <code>sem_post</code>: increment s.`,
      ]),
      P(`Each operation is atomic: at any time only one P or V can modify s. The semaphore invariant is <code>s &gt;= 0</code>.`),
      CODE(C`
#include <semaphore.h>

sem_t s;
sem_init(&s, 0, 1);   // &s, 0 = shared between threads of this process, initial value 1
sem_wait(&s);         // P: may block
sem_post(&s);         // V: never blocks
sem_destroy(&s);
`),
      NOTE(`<b>Correction:</b> the notes write <code>semwait()</code>, <code>sempost()</code> and <code>seminit()</code> in several places. The real names have an underscore: <code>sem_wait</code>, <code>sem_post</code>, <code>sem_init</code>. The point stands: <code>sem_wait</code> is blocking and <code>sem_post</code> is not.`),
      H("Example: a binary semaphore"),
      P(`With <code>sem_init(&amp;s, 0, 1)</code> two threads can share a critical section:`),
      TABLE(["Value of s", "Thread 1", "Thread 2"], [
        ["1", "", ""],
        ["0", "sem_wait(&s), enters the critical section", ""],
        ["0", "", "sem_wait(&s): s is 0, so it blocks"],
        ["1 (Thread 2 wakes and takes it, so back to 0)", "sem_post(&s), leaves", "wakes, enters the critical section"],
        ["1", "", "sem_post(&s), leaves"],
      ]),
      H("Semaphores and task-dependency graphs"),
      P(`This is the most common exam use. The recipe has two parts. Each arrow in the graph is a semaphore, initialised to 0 ("the task has not happened yet"). A task <code>sem_wait</code>s on each incoming arrow before its logic, and <code>sem_post</code>s on each outgoing arrow after its logic. Initial values other than 0 appear only when a task needs to be allowed to start, as in the loop below.`),
      DIAGRAM("semaphore-dependency"),
      H("Variation 1: a chain, T1 to T2 to T3"),
      CODE(C`
sem_init(&a, 0, 0);
sem_init(&b, 0, 0);

T1() {  /* activities */      sem_post(&a);        // a: 0 -> 1
}
T2() {  sem_wait(&a);         // blocks while a == 0, then a goes 1 -> 0
        /* logic */           sem_post(&b);
}
T3() {  sem_wait(&b);         /* logic */
}
`),
      H("Variation 2: two tasks join into one (T1 and T2 to T3)"),
      CODE(C`
sem_init(&a, 0, 0);
sem_init(&b, 0, 0);

T1() {  /* logic */   sem_post(&a);  }
T2() {  /* logic */   sem_post(&b);  }
T3() {  sem_wait(&a);
        sem_wait(&b);
        /* logic */
}
`),
      H("Variation 3: a loop, T1 to T2 to T3 and back to T1"),
      P(`A third semaphore <code>c</code> closes the cycle. It is initialised to 1, so T1 can do the first round. T3 posts c when a round is finished, allowing T1 to start the next one.`),
      CODE(C`
sem_init(&a, 0, 0);
sem_init(&b, 0, 0);
sem_init(&c, 0, 1);       // T1 may go first

T1() {  sem_wait(&c);  /* activities */   sem_post(&a);  }
T2() {  sem_wait(&a);  /* logic */        sem_post(&b);  }
T3() {  sem_wait(&b);  /* logic */        sem_post(&c);  }
`),
      H("Variation 4: one task releases two (T1 to T2 and T3), two semaphores"),
      CODE(C`
sem_init(&a, 0, 0);
sem_init(&b, 0, 0);

T1() {  /* logic */   sem_post(&a);
                      sem_post(&b);  }
T2() {  sem_wait(&a);  /* logic */  }
T3() {  sem_wait(&b);  /* logic */  }
`),
      H("Variation 5: the same, with one shared semaphore"),
      CODE(C`
sem_init(&a, 0, 0);

T1() {  /* logic */   sem_post(&a);
                      sem_post(&a);  }
T2() {  sem_wait(&a);  /* logic */  }
T3() {  sem_wait(&a);  /* logic */  }
`),
      P(`Here a is one counter that both T2 and T3 wait on. Two scenarios are possible and both are correct:`),
      TABLE(["Scenario", "a over time"], [
        ["T1 posts, then T2 wakes before the second post", "post: 0 to 1, T2 wakes and decrements 1 to 0, post: 0 to 1, T3 wakes: 1 to 0"],
        ["T1 posts twice before anyone runs", "post: 0 to 1, post: 1 to 2, T2 wakes: 2 to 1, T3 wakes: 1 to 0"],
      ]),
      P(`Either T2 or T3 may be the one that wakes first. What matters is that the counter ends at 0 and each waiter is released exactly once. With two arrows you can name the semaphores separately (variation 4) and decide which task is released.`),
      H("Semaphores and mutexes compared"),
      P(`A mutex provides mutual exclusion like a binary semaphore (a semaphore initialised to 1). Mutexes are less flexible:`),
      TABLE(["Mutex", "Semaphore"], [
        ["A locked mutex has an owner. The thread that locks it must unlock it.", "A semaphore has no owner. One thread can wait and another post."],
        ["Initially unlocked.", "Can be initialised to any value, including 0, which acts like an initially locked state."],
        ["Only two states: unlocked and locked. A single bit.", "A counter with values 0 to N: wait decrements after waiting until the value is greater than 0, post increments."],
      ]),
      H("Synchronising with semaphores: ping and pong"),
      P(`Thread T1 prints ping in an endless loop and thread T2 prints pong. To get ping, pong, ping, pong... use two semaphores: ping_s starts at 1 (T1 goes first) and pong_s at 0. T1 does <code>sem_wait(&amp;ping_s); printf("ping\\n"); sem_post(&amp;pong_s);</code>. T2 is the mirror image with the semaphores swapped. This is the <i>pingpong</i> mission.`),
      H("Critique of lock-based synchronisation"),
      P(`"Locks do not compose." Large programs are built from parts. While holding a lock it is a problem to call code you do not control, because that code might take locks too and break your locking hierarchy, causing deadlock. To compose software from parts you would need to know the exact locking behaviour of every part. That is tedious when code calls code that calls other code.`),
      H("Potential problems with thread synchronisation"),
      LIST([
        `<b>Deadlock</b>: threads wait for each other in a cycle.`,
        `<b>Livelock</b>: two or more threads are busy synchronising and make no progress on what they actually want to compute. The "After you..." philosophers who all politely put the chopstick down again are the picture.`,
        `<b>Starvation</b>: one thread is never allowed into the critical section. A fairness property is needed to make sure every thread can progress.`,
      ]),
      QUIZ("t4-q1", "T1 and T2 both must finish before T3 starts. Which setup is correct?",
        ["a and b start at 0. T1 posts a, T2 posts b, T3 waits a then b.", "a starts at 1. T1 waits a, T2 waits a, T3 posts a twice.", "a and b start at 1. T3 waits a and b first.", "One mutex locked by T1, unlocked by T3."], 0,
        `One semaphore per arrow, each at 0. The tasks that finish first post, and T3 waits on both incoming arrows.`),
      QUIZ("t4-q2", "Why is a mutex not suitable for the T1 to T2 dependency?",
        ["Mutexes cannot be used in more than one function.", "A mutex must be unlocked by the thread that locked it, and T1 would need to lock it for T2 to unlock.", "A mutex is too slow.", "It is, a mutex is fine."], 1,
        `A mutex has an owner. The signalling pattern needs one thread to post and a different thread to wait, which a semaphore allows.`),
    ],
  });

  // =================================================================== t5
  add({
    id: "t5", slug: "barriers", title: "Barriers and producer-consumer", ref: "Lecture 11",
    brief: [
      P(`A <b>barrier</b> is a meeting point. Each participating thread calls <code>pthread_barrier_wait</code> and blocks until the specified number of threads have arrived. Then all are released together. It is the tool for phased computations where each step needs the previous step's results from everybody.`),
      DIAGRAM("barrier-sync"),
      P(`The <b>producer-consumer problem</b>: a producer inserts items into a bounded buffer, a consumer removes them. The consumer must block while the buffer is empty and the producer must block while it is full. Semaphores solve it with one counting the free slots and one counting the filled slots. Condition variables solve it together with a mutex.`),
      CODE(C`
pthread_barrier_init(&mybarrier, NULL, 3);   // opens when 3 threads have arrived
/* in each of the 3 threads: */
pthread_barrier_wait(&mybarrier);
`),
    ],
    missions: [
      {
        id: "phases", title: "Two phases with a barrier",
        text: `Every thread in <code>phases.c</code> prints <code>phase 1</code>, then <code>phase 2</code>, but the threads are out of step. Add a barrier so that all three <code>phase 1</code> lines come before any <code>phase 2</code> line.`,
        files: {
          "phases.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

#define N 3

pthread_barrier_t mybarrier;

void *tfunc(void *arg) {
    long id = (long)arg;
    usleep((N - id) * 1000);
    printf("thread %ld: phase 1\n", id);
    /* TODO: wait here until all N threads have finished phase 1 */
    printf("thread %ld: phase 2\n", id);
    return NULL;
}

int main(void) {
    pthread_t thr[N];
    long j;
    pthread_barrier_init(&mybarrier, NULL, N);
    for (j = 0; j < N; j++) {
        pthread_create(&thr[j], NULL, tfunc, (void *)j);
    }
    for (j = 0; j < N; j++) {
        pthread_join(thr[j], NULL);
    }
    pthread_barrier_destroy(&mybarrier);
    return 0;
}
`,
        },
        check: (sh, w) => {
          if (!/pthread_barrier_wait/.test(code(w, "phases.c"))) return false;
          return sweep(w, "phases.c", undefined, 6).every(r => {
            const l = lines(r);
            return r.status === 0 && l.length === 6 && l.slice(0, 3).every(x => /phase 1/.test(x)) && l.slice(3).every(x => /phase 2/.test(x));
          });
        },
        solution: {
          files: {
            "phases.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

#define N 3

pthread_barrier_t mybarrier;

void *tfunc(void *arg) {
    long id = (long)arg;
    usleep((N - id) * 1000);
    printf("thread %ld: phase 1\n", id);
    pthread_barrier_wait(&mybarrier);
    printf("thread %ld: phase 2\n", id);
    return NULL;
}

int main(void) {
    pthread_t thr[N];
    long j;
    pthread_barrier_init(&mybarrier, NULL, N);
    for (j = 0; j < N; j++) {
        pthread_create(&thr[j], NULL, tfunc, (void *)j);
    }
    for (j = 0; j < N; j++) {
        pthread_join(thr[j], NULL);
    }
    pthread_barrier_destroy(&mybarrier);
    return 0;
}
`,
          },
        },
      },
      {
        id: "generations", title: "A simulation: each generation needs the last",
        text: `Four threads each own one cell of <code>cur[]</code>, starting at <code>1 0 0 0</code>. In each of 3 generations a cell becomes <code>cur[id-1] + cur[id]</code> (wrapping around), computed from the <i>previous</i> generation. The correct result is <code>1 3 3 1</code>. The starter updates in place, which reads half-updated values. Use <code>next[]</code> and barriers so all threads read before any thread writes.`,
        files: {
          "generations.c": C`#include <stdio.h>
#include <pthread.h>

#define N 4
#define GENERATIONS 3

int cur[N] = {1, 0, 0, 0};
int next[N];
pthread_barrier_t bar;

void *tfunc(void *arg) {
    long id = (long)arg;
    int g;
    for (g = 0; g < GENERATIONS; g++) {
        cur[id] = cur[(id + N - 1) % N] + cur[id];
    }
    return NULL;
}

int main(void) {
    pthread_t thr[N];
    long j;
    pthread_barrier_init(&bar, NULL, N);
    for (j = 0; j < N; j++) {
        pthread_create(&thr[j], NULL, tfunc, (void *)j);
    }
    for (j = 0; j < N; j++) {
        pthread_join(thr[j], NULL);
    }
    printf("result: %d %d %d %d\n", cur[0], cur[1], cur[2], cur[3]);
    return 0;
}
`,
        },
        hint: `Per generation: compute into <code>next[id]</code>, barrier, copy to <code>cur[id]</code>, barrier. Why two barriers?`,
        check: (sh, w) => /pthread_barrier_wait/.test(code(w, "generations.c")) && allExact(sweep(w, "generations.c", undefined, 10), "result: 1 3 3 1\n"),
        solution: {
          files: {
            "generations.c": C`#include <stdio.h>
#include <pthread.h>

#define N 4
#define GENERATIONS 3

int cur[N] = {1, 0, 0, 0};
int next[N];
pthread_barrier_t bar;

void *tfunc(void *arg) {
    long id = (long)arg;
    int g;
    for (g = 0; g < GENERATIONS; g++) {
        next[id] = cur[(id + N - 1) % N] + cur[id];
        pthread_barrier_wait(&bar);
        cur[id] = next[id];
        pthread_barrier_wait(&bar);
    }
    return NULL;
}

int main(void) {
    pthread_t thr[N];
    long j;
    pthread_barrier_init(&bar, NULL, N);
    for (j = 0; j < N; j++) {
        pthread_create(&thr[j], NULL, tfunc, (void *)j);
    }
    for (j = 0; j < N; j++) {
        pthread_join(thr[j], NULL);
    }
    printf("result: %d %d %d %d\n", cur[0], cur[1], cur[2], cur[3]);
    return 0;
}
`,
          },
        },
      },
      {
        id: "boundedbuf", title: "Bounded buffer with semaphores",
        text: `<code>boundedbuf.c</code> has a ring buffer of 4 slots, one producer and one consumer, and no synchronisation. Add two semaphores: <code>empty_slots</code> (starts at the buffer size) and <code>full_slots</code> (starts at 0). The consumer must print <code>consumed 1</code> to <code>consumed 12</code> in order and then <code>sum 78</code>.`,
        files: {
          "boundedbuf.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define SIZE 4
#define ITEMS 12

int buf[SIZE];
sem_t empty_slots, full_slots;

void *producer(void *arg) {
    int i;
    for (i = 1; i <= ITEMS; i++) {
        /* TODO: wait for a free slot */
        buf[(i - 1) % SIZE] = i;
        /* TODO: announce a filled slot */
    }
    return NULL;
}

void *consumer(void *arg) {
    int i, sum = 0, item;
    for (i = 1; i <= ITEMS; i++) {
        /* TODO: wait for a filled slot */
        item = buf[(i - 1) % SIZE];
        /* TODO: announce a free slot */
        printf("consumed %d\n", item);
        sum += item;
    }
    printf("sum %d\n", sum);
    return NULL;
}

int main(void) {
    pthread_t p, c;
    sem_init(&empty_slots, 0, 0);
    sem_init(&full_slots, 0, 0);
    pthread_create(&p, NULL, producer, NULL);
    pthread_create(&c, NULL, consumer, NULL);
    pthread_join(p, NULL);
    pthread_join(c, NULL);
    return 0;
}
`,
        },
        hint: `Producer: wait on empty_slots before writing, post full_slots after. Consumer: the reverse.`,
        check: (sh, w) => {
          const s = code(w, "boundedbuf.c");
          if (!/sem_wait/.test(s) || !/sem_post/.test(s)) return false;
          let e = "";
          for (let i = 1; i <= 12; i++) e += `consumed ${i}\n`;
          e += "sum 78\n";
          return allExact(sweep(w, "boundedbuf.c", undefined, 8), e);
        },
        solution: {
          files: {
            "boundedbuf.c": C`#include <stdio.h>
#include <pthread.h>
#include <semaphore.h>

#define SIZE 4
#define ITEMS 12

int buf[SIZE];
sem_t empty_slots, full_slots;

void *producer(void *arg) {
    int i;
    for (i = 1; i <= ITEMS; i++) {
        sem_wait(&empty_slots);
        buf[(i - 1) % SIZE] = i;
        sem_post(&full_slots);
    }
    return NULL;
}

void *consumer(void *arg) {
    int i, sum = 0, item;
    for (i = 1; i <= ITEMS; i++) {
        sem_wait(&full_slots);
        item = buf[(i - 1) % SIZE];
        sem_post(&empty_slots);
        printf("consumed %d\n", item);
        sum += item;
    }
    printf("sum %d\n", sum);
    return NULL;
}

int main(void) {
    pthread_t p, c;
    sem_init(&empty_slots, 0, SIZE);
    sem_init(&full_slots, 0, 0);
    pthread_create(&p, NULL, producer, NULL);
    pthread_create(&c, NULL, consumer, NULL);
    pthread_join(p, NULL);
    pthread_join(c, NULL);
    return 0;
}
`,
          },
        },
      },
      {
        id: "condvar", title: "Condition variables: block instead of spin",
        text: `<code>condvar.c</code> passes five items through a one-slot buffer guarded by <code>data_mutex</code>. As written the consumer does not wait, so it prints <code>got 0</code>. Use <code>pthread_cond_wait</code> inside a <code>while</code> loop on both sides, and <code>pthread_cond_signal</code> to wake the other thread. Expected: <code>got 10</code>, <code>got 20</code>, ... <code>got 50</code>.`,
        files: {
          "condvar.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

#define ITEMS 5

int slot = 0;
int data_avail = 0;
pthread_mutex_t data_mutex = PTHREAD_MUTEX_INITIALIZER;
pthread_cond_t data_cond = PTHREAD_COND_INITIALIZER;
pthread_cond_t space_cond = PTHREAD_COND_INITIALIZER;

void *producer(void *arg) {
    int i;
    for (i = 1; i <= ITEMS; i++) {
        usleep(500);
        pthread_mutex_lock(&data_mutex);
        /* TODO: while the slot is still full, wait on space_cond */
        slot = i * 10;
        data_avail = 1;
        /* TODO: signal data_cond */
        pthread_mutex_unlock(&data_mutex);
    }
    return NULL;
}

void *consumer(void *arg) {
    int i;
    for (i = 1; i <= ITEMS; i++) {
        pthread_mutex_lock(&data_mutex);
        /* TODO: while no data is available, wait on data_cond */
        printf("got %d\n", slot);
        data_avail = 0;
        /* TODO: signal space_cond */
        pthread_mutex_unlock(&data_mutex);
    }
    return NULL;
}

int main(void) {
    pthread_t p, c;
    pthread_create(&p, NULL, producer, NULL);
    pthread_create(&c, NULL, consumer, NULL);
    pthread_join(p, NULL);
    pthread_join(c, NULL);
    return 0;
}
`,
        },
        hint: `<code>while (data_avail == 0) pthread_cond_wait(&amp;data_cond, &amp;data_mutex);</code> The wait releases the mutex while sleeping and takes it back before returning.`,
        check: (sh, w) => {
          const s = code(w, "condvar.c");
          if (!/pthread_cond_wait/.test(s) || !/pthread_cond_(signal|broadcast)/.test(s) || count(s, /while\s*\(/g) < 2) return false;
          return allExact(sweep(w, "condvar.c", undefined, 8), "got 10\ngot 20\ngot 30\ngot 40\ngot 50\n");
        },
        solution: {
          files: {
            "condvar.c": C`#include <stdio.h>
#include <unistd.h>
#include <pthread.h>

#define ITEMS 5

int slot = 0;
int data_avail = 0;
pthread_mutex_t data_mutex = PTHREAD_MUTEX_INITIALIZER;
pthread_cond_t data_cond = PTHREAD_COND_INITIALIZER;
pthread_cond_t space_cond = PTHREAD_COND_INITIALIZER;

void *producer(void *arg) {
    int i;
    for (i = 1; i <= ITEMS; i++) {
        usleep(500);
        pthread_mutex_lock(&data_mutex);
        while (data_avail == 1) {
            pthread_cond_wait(&space_cond, &data_mutex);
        }
        slot = i * 10;
        data_avail = 1;
        pthread_cond_signal(&data_cond);
        pthread_mutex_unlock(&data_mutex);
    }
    return NULL;
}

void *consumer(void *arg) {
    int i;
    for (i = 1; i <= ITEMS; i++) {
        pthread_mutex_lock(&data_mutex);
        while (data_avail == 0) {
            pthread_cond_wait(&data_cond, &data_mutex);
        }
        printf("got %d\n", slot);
        data_avail = 0;
        pthread_cond_signal(&space_cond);
        pthread_mutex_unlock(&data_mutex);
    }
    return NULL;
}

int main(void) {
    pthread_t p, c;
    pthread_create(&p, NULL, producer, NULL);
    pthread_create(&c, NULL, consumer, NULL);
    pthread_join(p, NULL);
    pthread_join(c, NULL);
    return 0;
}
`,
          },
        },
      },
    ],
    notes: [
      H("Barriers"),
      P(`A <b>barrier</b> is a synchronisation point at which a certain number of threads must arrive before any participating thread can continue. Participating threads call <code>pthread_barrier_wait()</code> and block until the specified number of threads have called it.`),
      CODE(C`
pthread_t thr[3];
pthread_barrier_t mybarrier;

void *tfunc(void *arg) {
    int i;
    for (i = 1; i < MAX_GENERATIONS; i++) {
        // participate in computing generation i from generation i-1:
        ...
        pthread_barrier_wait(&mybarrier);   // wait until all 3 threads arrive
    }
}

int main() {
    int i, j;
    pthread_barrier_init(&mybarrier, NULL, 3);   // a barrier for 3 threads
    for (j = 0; j < 3; j++) {
        pthread_create(&thr[j], NULL, tfunc, (void *)j);
    }
    pthread_exit(NULL);   // exit the main thread
}
`),
      DIAGRAM("barrier-sync"),
      H("Coding barriers"),
      LIST([
        `A barrier has type <code>pthread_barrier_t</code>.`,
        `<code>pthread_barrier_init(&amp;b, NULL, count)</code>: first argument is the barrier, second is attributes (NULL for defaults), third is the number of threads needed to open it. With 3, the first two threads to call wait will block, and the third opens the barrier so all three continue.`,
        `<code>pthread_barrier_wait(&amp;b)</code> blocks on the barrier.`,
        `<code>pthread_barrier_destroy(&amp;b)</code> releases it.`,
      ]),
      P(`The lecture's example is a simulation in which each iteration depends on the previous one. The threads each do part of a step (for instance T1 checks content, T2 checks authentication, T3 performs the calculation), all meet at the barrier, and only then start the next step. The in-place update in the <i>generations</i> mission shows why: without the barrier, a thread would read a neighbour's cell before or after it was updated. When a thread must both read others' old values and write its own, use two barriers per step.`),
      H("The producer and consumer problem"),
      P(`A shared queue sits between a <b>producer</b> thread (inserts at the back) and a <b>consumer</b> thread (removes from the front). The consumer can only read when the queue is not empty. The producer can only insert when it is not full. Synchronising the producer on "not full" works the same as the consumer on "not empty", so the notes work out only the consumer side.`),
      DIAGRAM("producer-consumer"),
      H("A first attempt: spinning"),
      P(`A global <code>data_avail</code> tells the consumer whether data is available (1) or the queue is empty (0). The queue and the flag are shared, so a mutex <code>data_mutex</code> protects them.`),
      CODE(C`
int data_avail = 0;
pthread_mutex_t data_mutex = PTHREAD_MUTEX_INITIALIZER;

void *producer(void *arg) {
    /* produce data */
    pthread_mutex_lock(&data_mutex);
    /* insert data into queue */
    data_avail = 1;                       // tell the consumer
    pthread_mutex_unlock(&data_mutex);
}

void *consumer(void *arg) {
    int GotItem = 0;
    while (GotItem == 0) {                // spin
        pthread_mutex_lock(&data_mutex);
        if (data_avail == 1) {
            /* fetch data item from queue */
            if (queue is empty) data_avail = 0;
            GotItem = 1;
        }
        pthread_mutex_unlock(&data_mutex);
    }
    consume_data();
}
`),
      P(`This is correct but wasteful: the consumer <b>spins</b> (busy-waits), burning CPU cycles in the loop until an item appears. We want the consumer to <b>block</b> until data is available.`),
      H("Condition variables"),
      LIST([
        `<code>pthread_cond_wait(condition, mutex)</code>: blocks the thread until the condition is signalled. It must be called with the mutex locked. It <b>automatically releases the mutex</b> while waiting, and when it returns (the condition has been signalled) the mutex is locked again.`,
        `<code>pthread_cond_signal(condition)</code>: wakes up (at least) one thread waiting on the condition variable. If nobody is waiting, it has no effect: the signal is lost, which is fine because the consumer checks the flag before waiting.`,
        `<code>pthread_cond_broadcast(condition)</code>: wakes all threads blocked on the condition. If only one can get the resource, the others must go back to blocking, which is the <b>thundering herd</b> problem.`,
      ]),
      NOTE(`<b>Correction:</b> the notes say <code>cond_signal</code> must be called after the mutex is locked and the mutex unlocked afterwards. That is the safe convention, and what the examples do. POSIX also allows signalling without holding the mutex. What is not optional: always wait inside a <code>while</code> loop that re-checks the condition, because a wake-up does not prove the condition is true. (The notes' declaration <code>pthread_cont_t</code> is a typo for <code>pthread_cond_t</code>.)`),
      CODE(C`
int data_avail = 0;
pthread_mutex_t data_mutex = PTHREAD_MUTEX_INITIALIZER;
pthread_cond_t data_cond = PTHREAD_COND_INITIALIZER;

void *producer(void *arg) {
    /* produce data */
    pthread_mutex_lock(&data_mutex);
    /* insert data into queue */
    data_avail = 1;
    pthread_cond_signal(&data_cond);     // wake the consumer
    pthread_mutex_unlock(&data_mutex);
}

void *consumer(void *arg) {
    pthread_mutex_lock(&data_mutex);
    while (data_avail == 0) {
        pthread_cond_wait(&data_cond, &data_mutex);   // sleep, mutex released
    }
    /* woken up: we hold the mutex again */
    /* extract data from queue */
    if (queue is empty) data_avail = 0;
    pthread_mutex_unlock(&data_mutex);
    consume_data();
}
`),
      H("Consumer blocking on a condition: the timeline"),
      TABLE(["Event", "data_mutex", "data_avail"], [
        ["Consumer locks the mutex and sees data_avail == 0", "owned by consumer", "0"],
        ["Consumer calls pthread_cond_wait: it joins the condition's waiting queue and releases the mutex. It now uses no CPU.", "free", "0"],
        ["Producer locks the mutex and sets data_avail = 1", "owned by producer", "1"],
        ["Producer calls pthread_cond_signal: the consumer moves from the condition queue to the mutex queue", "owned by producer", "1"],
        ["Producer unlocks the mutex. The consumer acquires it and resumes, rechecks data_avail == 1, extracts the item.", "owned by consumer", "1"],
      ]),
      P(`The waiting consumer relinquishes the mutex. Otherwise the producer could never lock it and produce.`),
      QUIZ("t5-q1", "Four threads call pthread_barrier_wait on a barrier initialised with count 4. When are they released?",
        ["Immediately, the first one that calls it releases the rest.", "When the fourth thread has called pthread_barrier_wait.", "After 4 microseconds.", "When main calls pthread_barrier_destroy."], 1,
        `The first three block. The fourth call opens the barrier and all four continue.`),
      QUIZ("t5-q2", "Why must pthread_cond_wait be called with the mutex locked, and what does it do to the mutex?",
        ["It keeps the mutex locked, so the producer must wait.", "It releases the mutex while sleeping and relocks it before returning.", "It destroys the mutex.", "It does not use the mutex, the argument is ignored."], 1,
        `The release lets the producer take the mutex and change the state. The relock on return means the consumer can safely read the shared data again.`),
    ],
  });

  // =================================================================== f1
  const SUMC = C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define N 100
#define MAXT 8

int a[N];

struct Task {
    int id;
    int lo;
    int hi;
    long sum;
};

void *partial(void *arg) {
    struct Task *t = (struct Task *)arg;
    int i;
    t->sum = 0;
    for (i = t->lo; i < t->hi; i++) {
        t->sum += a[i];
    }
    return NULL;
}

int main(int argc, char **argv) {
    int T = atoi(argv[1]);
    pthread_t tid[MAXT];
    struct Task task[MAXT];
    long total = 0;
    int i, chunk = N / T;
    for (i = 0; i < N; i++) {
        a[i] = (i * 7) % 13 + 1;
    }
    for (i = 0; i < T; i++) {
        task[i].id = i;
        task[i].lo = i * chunk;
        task[i].hi = (i == T - 1) ? N : (i + 1) * chunk;
        pthread_create(&tid[i], NULL, partial, &task[i]);
    }
    for (i = 0; i < T; i++) {
        pthread_join(tid[i], NULL);
        printf("thread %d: [%d, %d) sum=%ld\n", i, task[i].lo, task[i].hi, task[i].sum);
        total += task[i].sum;
    }
    printf("total = %ld\n", total);
    return 0;
}
`;
  const arrA = []; for (let i = 0; i < 100; i++) arrA.push((i * 7) % 13 + 1);
  const expectSum = T => {
    const chunk = Math.floor(100 / T); let out = "", total = 0;
    for (let i = 0; i < T; i++) {
      const lo = i * chunk, hi = i === T - 1 ? 100 : (i + 1) * chunk;
      let s = 0; for (let k = lo; k < hi; k++) s += arrA[k];
      out += `thread ${i}: [${lo}, ${hi}) sum=${s}\n`; total += s;
    }
    return out + `total = ${total}\n`;
  };
  const expectMax = (T, vals) => {
    const n = vals.length, chunk = Math.floor(n / T); let out = "", best = -1e9, bi = -1;
    for (let i = 0; i < T; i++) {
      const lo = i * chunk, hi = i === T - 1 ? n : (i + 1) * chunk;
      let m = -1e9, mi = -1;
      for (let k = lo; k < hi; k++) if (vals[k] > m) { m = vals[k]; mi = k; }
      out += `thread ${i}: [${lo}, ${hi}) max=${m} at ${mi}\n`;
      if (m > best) { best = m; bi = mi; }
    }
    return out + `max = ${best} at index ${bi}\n`;
  };
  const sorted = a => a.slice().sort((x, y) => x - y);

  add({
    id: "f1", slug: "reduction", title: "Divide and conquer and reduction", ref: "Lecture 11",
    brief: [
      P(`Data parallelism means splitting one job into pieces that run at the same time. <b>Divide and conquer</b> does it recursively: split the problem, solve the halves (in new threads), then merge the answers. A <b>reduction</b> combines many values into one with an associative operator such as sum, product or maximum.`),
      DIAGRAM("divide-conquer-reduction"),
      P(`With P cores and N values (P less than N), the practical plan is: P threads each add N/P items sequentially into a <i>private</i> partial result, then the partial results are combined, in a tree or by the main thread after joining. Private partial results mean no locks and no races.`),
      CODE(C`
for (i = lo; i < hi; i++)
    private_sum[id] += a[i];     // each thread, its own slot
/* after pthread_join: total = private_sum[0] + ... + private_sum[T-1] */
`),
    ],
    missions: [
      {
        id: "splitsum", title: "Sum an array by splitting it among threads",
        text: `<code>sum.c</code> fills <code>a[]</code> with 100 values, creates T threads (from <code>argv[1]</code>) and joins them. Fill in <code>partial</code> and the missing parts of <code>main</code>.`,
        files: {
          "sum.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define N 100
#define MAXT 8

int a[N];

struct Task {
    int id;
    int lo;
    int hi;
    long sum;
};

void *partial(void *arg) {
    struct Task *t = (struct Task *)arg;
    /* TODO: add a[lo] .. a[hi-1] into t->sum */
    return NULL;
}

int main(int argc, char **argv) {
    int T = atoi(argv[1]);
    pthread_t tid[MAXT];
    struct Task task[MAXT];
    long total = 0;
    int i, chunk = N / T;
    for (i = 0; i < N; i++) {
        a[i] = (i * 7) % 13 + 1;
    }
    /* TODO: fill each task (the last thread also takes the remainder) and create the threads */
    /* TODO: join in order; print "thread k: [lo, hi) sum=s" for each; add the sums into total */
    printf("total = %ld\n", total);
    return 0;
}
`,
        },
        hint: `Thread k gets <code>lo = k*chunk</code> and <code>hi = (k+1)*chunk</code>, except the last thread, which gets <code>hi = N</code>. Pass <code>&amp;task[k]</code> as the argument.`,
        check: (sh, w) => {
          if (!/pthread_create/.test(code(w, "sum.c"))) return false;
          return [1, 3, 4, 7].every(T => { const r = R(w, "sum.c", { args: A(T) }); return r.status === 0 && r.out === expectSum(T); });
        },
        solution: { files: { "sum.c": SUMC } },
      },
      {
        id: "private", title: "Replace the racy shared sum",
        text: `All threads in <code>racysum.c</code> add straight into one global <code>sum</code>. It loses updates. Fix it so every thread builds a private partial sum (no lock inside the loop) and the final total is <code>sum = 22000</code> under every schedule.`,
        files: {
          "racysum.c": C`#include <stdio.h>
#include <pthread.h>

#define N 4000
#define T 4

int a[N];
long sum = 0;

void *tfunc(void *arg) {
    long id = (long)arg;
    int per = N / T;
    int start = id * per, i;
    for (i = start; i < start + per; i++) {
        sum = sum + a[i];
    }
    return NULL;
}

int main(void) {
    pthread_t tid[T];
    long k;
    int i;
    for (i = 0; i < N; i++) {
        a[i] = i % 10 + 1;
    }
    for (k = 0; k < T; k++) {
        pthread_create(&tid[k], NULL, tfunc, (void *)k);
    }
    for (k = 0; k < T; k++) {
        pthread_join(tid[k], NULL);
    }
    printf("sum = %ld\n", sum);
    return 0;
}
`,
        },
        hint: `Use <code>long private_sum[T]</code> (or a local variable plus one lock after the loop). Combine in main after the joins.`,
        check: (sh, w) => {
          const s = code(w, "racysum.c");
          if (/for\s*\([^)]*\)\s*\{?[^}]*pthread_mutex_lock/.test(s)) return false;
          return allExact(sweep(w, "racysum.c", undefined, 15), "sum = 22000\n");
        },
        solution: {
          files: {
            "racysum.c": C`#include <stdio.h>
#include <pthread.h>

#define N 4000
#define T 4

int a[N];
long sum = 0;
long private_sum[T];

void *tfunc(void *arg) {
    long id = (long)arg;
    int per = N / T;
    int start = id * per, i;
    for (i = start; i < start + per; i++) {
        private_sum[id] = private_sum[id] + a[i];
    }
    return NULL;
}

int main(void) {
    pthread_t tid[T];
    long k;
    int i;
    for (i = 0; i < N; i++) {
        a[i] = i % 10 + 1;
    }
    for (k = 0; k < T; k++) {
        pthread_create(&tid[k], NULL, tfunc, (void *)k);
    }
    for (k = 0; k < T; k++) {
        pthread_join(tid[k], NULL);
        sum = sum + private_sum[k];
    }
    printf("sum = %ld\n", sum);
    return 0;
}
`,
          },
        },
      },
      {
        id: "treesum", title: "Pairwise (tree) summation with barriers",
        text: `<code>treesum.c</code> starts 8 threads, one per array element (values come from <code>argv</code>). Implement pairwise summation: at level s = 1, 2, 4, thread <code>id</code> with <code>id % (2*s) == 0</code> adds <code>a[id+s]</code> into <code>a[id]</code>. All threads wait at the barrier after every level. At the end <code>a[0]</code> holds the sum.`,
        files: {
          "treesum.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define N 8

long a[N];
pthread_barrier_t bar;

void *tfunc(void *arg) {
    long id = (long)arg;
    /* TODO: for s = 1, 2, 4: if id is a multiple of 2*s add a[id + s] into a[id]; wait at the barrier after every level */
    return NULL;
}

int main(int argc, char **argv) {
    pthread_t tid[N];
    long k;
    for (k = 0; k < N; k++) {
        a[k] = atol(argv[k + 1]);
    }
    pthread_barrier_init(&bar, NULL, N);
    for (k = 0; k < N; k++) {
        pthread_create(&tid[k], NULL, tfunc, (void *)k);
    }
    for (k = 0; k < N; k++) {
        pthread_join(tid[k], NULL);
    }
    printf("sum = %ld\n", a[0]);
    return 0;
}
`,
        },
        hint: `Every thread must call the barrier at every level, even when it has nothing to add that level, or the barrier never opens.`,
        check: (sh, w) => {
          if (!/pthread_barrier_wait/.test(code(w, "treesum.c"))) return false;
          return [[[7, 3, 15, 10, 13, 18, 6, 4], 76], [[1, 2, 3, 4, 5, 6, 7, 8], 36], [[5, 5, 5, 5, 5, 5, 5, 6], 41]].every(([v, e]) => {
            return sweep(w, "treesum.c", A(...v), 4).every(r => r.status === 0 && r.out === `sum = ${e}\n`);
          });
        },
        solution: {
          files: {
            "treesum.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define N 8

long a[N];
pthread_barrier_t bar;

void *tfunc(void *arg) {
    long id = (long)arg;
    long s;
    for (s = 1; s < N; s = s * 2) {
        if (id % (2 * s) == 0) {
            a[id] = a[id] + a[id + s];
        }
        pthread_barrier_wait(&bar);
    }
    return NULL;
}

int main(int argc, char **argv) {
    pthread_t tid[N];
    long k;
    for (k = 0; k < N; k++) {
        a[k] = atol(argv[k + 1]);
    }
    pthread_barrier_init(&bar, NULL, N);
    for (k = 0; k < N; k++) {
        pthread_create(&tid[k], NULL, tfunc, (void *)k);
    }
    for (k = 0; k < N; k++) {
        pthread_join(tid[k], NULL);
    }
    printf("sum = %ld\n", a[0]);
    return 0;
}
`,
          },
        },
      },
      {
        id: "psort", title: "Parallel merge sort (scalable parallelism)",
        text: `Finish <code>msort</code> in <code>psort.c</code>. If the range has fewer than 2 elements return. Otherwise split at the middle. While <code>depth &lt; 2</code>, sort the left half in a <i>new thread</i> and the right half in the current thread, join, then <code>merge</code>. Below that depth, recurse sequentially. The program prints the sorted numbers it receives in <code>argv</code>.`,
        files: {
          "psort.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define MAXN 64

int a[MAXN], tmp[MAXN];

struct Job {
    int lo;
    int hi;
    int depth;
};

void merge(int lo, int mid, int hi) {
    int i = lo, j = mid, k = lo;
    while (i < mid && j < hi) {
        if (a[i] <= a[j]) tmp[k++] = a[i++];
        else tmp[k++] = a[j++];
    }
    while (i < mid) tmp[k++] = a[i++];
    while (j < hi) tmp[k++] = a[j++];
    for (k = lo; k < hi; k++) a[k] = tmp[k];
}

void *msort(void *arg) {
    struct Job *job = (struct Job *)arg;
    /* TODO: divide, sort both halves (left in a new thread while depth < 2), merge */
    return NULL;
}

int main(int argc, char **argv) {
    int n = argc - 1, i;
    struct Job root;
    for (i = 0; i < n; i++) {
        a[i] = atoi(argv[i + 1]);
    }
    root.lo = 0;
    root.hi = n;
    root.depth = 0;
    msort(&root);
    printf("sorted:");
    for (i = 0; i < n; i++) {
        printf(" %d", a[i]);
    }
    printf("\n");
    return 0;
}
`,
        },
        hint: `The left job needs its own struct (it must outlive the call to pthread_create). Join before you merge.`,
        check: (sh, w) => {
          const s = code(w, "psort.c");
          if (!/pthread_create/.test(s) || !/pthread_join/.test(s)) return false;
          return [[9, 4, 7, 1, 8, 2, 6, 3, 5, 0], [5, 3, 5, 1, 3, 9, 9, 0, 2, 2, 8, 1], [42], [3, 2, 1]].every(v => {
            return sweep(w, "psort.c", A(...v), 3).every(r => r.status === 0 && r.out === "sorted: " + sorted(v).join(" ") + "\n");
          });
        },
        solution: {
          files: {
            "psort.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define MAXN 64

int a[MAXN], tmp[MAXN];

struct Job {
    int lo;
    int hi;
    int depth;
};

void merge(int lo, int mid, int hi) {
    int i = lo, j = mid, k = lo;
    while (i < mid && j < hi) {
        if (a[i] <= a[j]) tmp[k++] = a[i++];
        else tmp[k++] = a[j++];
    }
    while (i < mid) tmp[k++] = a[i++];
    while (j < hi) tmp[k++] = a[j++];
    for (k = lo; k < hi; k++) a[k] = tmp[k];
}

void *msort(void *arg) {
    struct Job *job = (struct Job *)arg;
    struct Job left, right;
    int mid;
    if (job->hi - job->lo < 2) {
        return NULL;
    }
    mid = (job->lo + job->hi) / 2;
    left.lo = job->lo;
    left.hi = mid;
    left.depth = job->depth + 1;
    right.lo = mid;
    right.hi = job->hi;
    right.depth = job->depth + 1;
    if (job->depth < 2) {
        pthread_t t;
        pthread_create(&t, NULL, msort, &left);
        msort(&right);
        pthread_join(t, NULL);
    } else {
        msort(&left);
        msort(&right);
    }
    merge(job->lo, mid, job->hi);
    return NULL;
}

int main(int argc, char **argv) {
    int n = argc - 1, i;
    struct Job root;
    for (i = 0; i < n; i++) {
        a[i] = atoi(argv[i + 1]);
    }
    root.lo = 0;
    root.hi = n;
    root.depth = 0;
    msort(&root);
    printf("sorted:");
    for (i = 0; i < n; i++) {
        printf(" %d", a[i]);
    }
    printf("\n");
    return 0;
}
`,
          },
        },
      },
      {
        id: "maxred", title: "A different reduction: maximum and its index",
        text: `Write <code>maxred.c</code>: <code>./maxred T v1 v2 ...</code> splits the values among T threads in the same way as the sum (chunk = n/T, last thread takes the remainder). Each thread finds the maximum of its range and the index of its first occurrence. <code>main</code> joins in order, prints <code>thread k: [lo, hi) max=m at i</code> for each, then reduces to <code>max = M at index I</code> (on ties the smallest index wins).`,
        files: {
          "maxred.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define MAXN 64
#define MAXT 8

int a[MAXN];

struct Task {
    int lo;
    int hi;
    int max;
    int at;
};

void *find_max(void *arg) {
    struct Task *t = (struct Task *)arg;
    /* TODO: set t->max and t->at (index of the first occurrence) for a[lo..hi) */
    return NULL;
}

int main(int argc, char **argv) {
    /* TODO: read T and the values, split, create, join, print, reduce */
    printf("max = 0 at index 0\n");
    return 0;
}
`,
        },
        check: (sh, w) => {
          if (!/pthread_create/.test(code(w, "maxred.c"))) return false;
          return [[3, [4, 9, 2, 9, 1, 7, 9, 3]], [2, [5, 1, 8, 3, 8, 2]], [1, [3, 8]], [4, [1, 2, 3, 4, 5, 6, 7, 8, 9]]].every(([T, v]) => {
            const r = R(w, "maxred.c", { args: A(T, ...v) });
            return r.status === 0 && r.out === expectMax(T, v);
          });
        },
        solution: {
          files: {
            "maxred.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define MAXN 64
#define MAXT 8

int a[MAXN];

struct Task {
    int lo;
    int hi;
    int max;
    int at;
};

void *find_max(void *arg) {
    struct Task *t = (struct Task *)arg;
    int i;
    t->max = a[t->lo];
    t->at = t->lo;
    for (i = t->lo + 1; i < t->hi; i++) {
        if (a[i] > t->max) {
            t->max = a[i];
            t->at = i;
        }
    }
    return NULL;
}

int main(int argc, char **argv) {
    int T = atoi(argv[1]);
    int n = argc - 2, i, chunk;
    int best, best_at;
    pthread_t tid[MAXT];
    struct Task task[MAXT];
    for (i = 0; i < n; i++) {
        a[i] = atoi(argv[i + 2]);
    }
    chunk = n / T;
    for (i = 0; i < T; i++) {
        task[i].lo = i * chunk;
        task[i].hi = (i == T - 1) ? n : (i + 1) * chunk;
        pthread_create(&tid[i], NULL, find_max, &task[i]);
    }
    best = -1000000;
    best_at = -1;
    for (i = 0; i < T; i++) {
        pthread_join(tid[i], NULL);
        printf("thread %d: [%d, %d) max=%d at %d\n", i, task[i].lo, task[i].hi, task[i].max, task[i].at);
        if (task[i].max > best) {
            best = task[i].max;
            best_at = task[i].at;
        }
    }
    printf("max = %d at index %d\n", best, best_at);
    return 0;
}
`,
          },
        },
      },
    ],
    notes: [
      H("Recursion and divide and conquer"),
      LIST([
        `When a recursive call is made, the current computation is temporarily suspended with all its information, as for any function call.`,
        `A completely new copy of the procedure's data is used to evaluate the recursive call: a fresh set of local variables and its own arguments.`,
        `When the recursive call completes, its returned value completes the suspended computation. At the base case a value is returned to the caller, which returns to its caller, and so on until the initial call has the final answer.`,
      ]),
      NOTE(`Learn the divide-and-conquer strategies: binary search, mergesort, quicksort and so on. They are the standard examples.`),
      H("Parallelism in recursion"),
      P(`Each recursive call that splits the problem is a chance to start a thread.`),
      LIST([
        `<b>Unlimited parallelism</b>: create a new thread at every dividing step, down to the base case. The highest amount of <i>logical</i> parallelism (N = 2^levels threads). But towards the base cases the work per thread gets tiny and thread-creation overhead dominates. Only p, much smaller than N, threads run in <i>physical</i> parallel on p cores. If the number of ready threads exceeds the number of cores, Linux context-switches them, which is more overhead.`,
        `<b>Scalable parallelism</b>: the level at which you switch to sequential recursive calls depends on the number of available cores. In the mergesort example only the threads at the deepest recursion levels are active, the others block waiting for their children (<code>pthread_join</code>). Pro: the most efficient, scales to more cores. Con: harder to program.`,
      ]),
      P(`The <i>psort</i> mission uses the scalable form with a fixed depth limit.`),
      H("The divide-and-conquer parallelisation"),
      DIAGRAM("divide-conquer-reduction"),
      P(`The picture is a tree: split, split, base-case solve, merge, merge. Each dashed box in the notes' figure is one thread. Mergesort is the example: the left half is sorted by a new thread, the right half by the current one, then the parent joins and merges.`),
      H("Pairwise summation"),
      P(`The sequential sum <code>for (i = 0; i &lt; N; i++) sum += A[i];</code> takes N-1 steps (7 for 8 numbers), each depending on the last. Pairwise summation adds (x0+x1), (x2+x3), (x4+x5), (x6+x7), then adds those in pairs, and so on. For the numbers 7 3 15 10 13 18 6 4 the levels are 10 25 31 10, then 35 41, then 76.`),
      LIST([
        `The same number of operations, so no advantage on one CPU.`,
        `On a multicore, all additions on the same level can run in parallel: 3 steps instead of 7.`,
        `It requires the operation to be <b>associative</b>: a+b+c+d = (a+b)+(c+d).`,
      ]),
      H("Reduction"),
      P(`A <b>reduction operation</b> reduces a collection of data items to a single data item by repeatedly combining the items pairwise with a binary operator. The operator is usually associative and commutative.`),
      LIST([
        `Typical operators: sum (+), product (*), maximum.`,
        `Further examples: smallest array element, second-smallest element, a k-way histogram, the index of the first occurrence of x.`,
      ]),
      H("Schwartz's algorithm for + reduction"),
      P(`Given P cores and N values with P less than N:`),
      LIST([
        `Have P threads each add N/P items sequentially (cheap, no sharing, private partial results).`,
        `Combine the P intermediate sums with a P-leaf tree. For P = 4 that is four partial sums, two additions, then one more.`,
      ]),
      P(`This is exactly what the <i>sum.c</i> mission does, with the main thread doing the combining after the joins. Private partial results avoid the race on a shared sum that the <i>racysum</i> mission shows.`),
      QUIZ("f1-q1", "Why does pairwise summation need the operator to be associative?",
        ["Because threads cannot divide.", "Because it changes the grouping of the operations, from ((a+b)+c)+d to (a+b)+(c+d).", "Because the array must be sorted.", "Because mutexes require it."], 1,
        `Parallel reduction regroups the operands. If the operator is not associative, the grouping would change the answer.`),
    ],
  });

  // =================================================================== f2
  const WORKC = C`#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <time.h>
#include <pthread.h>

#define UNITS 8
#define UNIT_US 10000

double now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec * 1000.0 + ts.tv_nsec / 1e6;
}

void *worker(void *arg) {
    long units = (long)arg;
    long i;
    for (i = 0; i < units; i++) {
        usleep(UNIT_US);
    }
    return NULL;
}
`;

  add({
    id: "f2", slug: "performance", title: "Measuring performance and thread pools", ref: "Lecture 12",
    brief: [
      P(`<b>Speedup</b> is old running time divided by new running time. <b>Amdahl's law</b> says the sequential part of a program limits it: with p the fraction that can be parallelised and n threads, speedup = 1 / ((1 - p) + p/n). With p = 0.75 and n = 8 it is only 2.91, and even infinitely many threads give 4.`),
      DIAGRAM("speedup-curve"),
      P(`Real programs lose more to overhead, idle threads, contention and false sharing. A <b>thread pool</b> keeps N worker threads alive and feeds them from a queue of work items, so you pay for thread creation once and keep the load balanced. You can measure all of this in the simulator because it has a virtual clock: <code>usleep</code> advances the clock without wasting real time.`),
    ],
    missions: [
      {
        id: "amdahl", title: "Compute Amdahl numbers",
        text: `Write <code>amdahl.c</code>: <code>./amdahl p n</code> prints <code>speedup = S</code>, <code>efficiency = E</code> (speedup divided by n) and <code>limit = L</code> (1/(1-p) as n goes to infinity), each with 2 decimals. When p is 1 print <code>limit = unbounded</code>.`,
        files: {
          "amdahl.c": C`#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv) {
    double p = atof(argv[1]);
    int n = atoi(argv[2]);
    double speedup = 0.0;
    double efficiency = 0.0;
    /* TODO: speedup = 1 / ((1 - p) + p / n) */
    printf("speedup = %.2f\n", speedup);
    printf("efficiency = %.2f\n", efficiency);
    printf("limit = %.2f\n", 0.0);
    return 0;
}
`,
        },
        hint: `For p = 0.75 and n = 8 you should get speedup 2.91, efficiency 0.36 and limit 4.00.`,
        check: (sh, w) => [
          ["0.75", 8, "speedup = 2.91\nefficiency = 0.36\nlimit = 4.00\n"],
          ["0", 4, "speedup = 1.00\nefficiency = 0.25\nlimit = 1.00\n"],
          ["1", 16, "speedup = 16.00\nefficiency = 1.00\nlimit = unbounded\n"],
          ["0.5", 4, "speedup = 1.60\nefficiency = 0.40\nlimit = 2.00\n"],
          ["0.9", 10, "speedup = 5.26\nefficiency = 0.53\nlimit = 10.00\n"],
        ].every(([p, n, e]) => { const r = R(w, "amdahl.c", { args: A(p, n) }); return r.status === 0 && r.out === e; }),
        solution: {
          files: {
            "amdahl.c": C`#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv) {
    double p = atof(argv[1]);
    int n = atoi(argv[2]);
    double speedup = 1.0 / ((1.0 - p) + p / n);
    double efficiency = speedup / n;
    printf("speedup = %.2f\n", speedup);
    printf("efficiency = %.2f\n", efficiency);
    if (p >= 1.0) {
        printf("limit = unbounded\n");
    } else {
        printf("limit = %.2f\n", 1.0 / (1.0 - p));
    }
    return 0;
}
`,
          },
        },
      },
      {
        id: "measure", title: "Measure speedup with a virtual clock",
        text: `<code>measure.c</code> has 8 units of simulated work (each is 10 ms of <code>usleep</code>) and a timer. It currently does all the work in <code>main</code>, so it always takes about 80 ms. Split the units evenly among T threads (<code>./measure T</code>, T divides 8), so the elapsed time drops to about 80/T ms and the printed speedup follows.`,
        files: {
          "measure.c": WORKC + C`
int main(int argc, char **argv) {
    int T = atoi(argv[1]);
    pthread_t tid[UNITS];
    double start = now_ms();
    /* TODO: create T threads, each doing UNITS / T units, and join them */
    worker((void *)UNITS);
    double elapsed = now_ms() - start;
    printf("threads=%d elapsed=%.0f ms speedup=%.2f\n", T, elapsed, 80.0 / elapsed);
    return 0;
}
`,
        },
        hint: `Remove the direct call to <code>worker</code> in main and create T threads, each given <code>(void *)(long)(UNITS / T)</code>.`,
        check: (sh, w) => {
          if (!/pthread_create/.test(code(w, "measure.c"))) return false;
          return [1, 2, 4, 8].every(T => {
            return [R(w, "measure.c", { args: A(T), threadSchedule: "cooperative" }), R(w, "measure.c", { args: A(T), threadSchedule: "preemptive", seed: 2 })].every(r => {
              const m = /threads=(\d+) elapsed=(\d+) ms speedup=([\d.]+)/.exec(r.out);
              if (!m || r.status !== 0 || +m[1] !== T) return false;
              const want = 80 / T;
              return Math.abs(+m[2] - want) <= want * 0.2 + 1 && Math.abs(+m[3] - 80 / +m[2]) <= 0.06 * 80 / +m[2];
            });
          });
        },
        solution: {
          files: {
            "measure.c": WORKC + C`
int main(int argc, char **argv) {
    int T = atoi(argv[1]);
    pthread_t tid[UNITS];
    int i;
    double start = now_ms();
    for (i = 0; i < T; i++) {
        pthread_create(&tid[i], NULL, worker, (void *)(long)(UNITS / T));
    }
    for (i = 0; i < T; i++) {
        pthread_join(tid[i], NULL);
    }
    double elapsed = now_ms() - start;
    printf("threads=%d elapsed=%.0f ms speedup=%.2f\n", T, elapsed, 80.0 / elapsed);
    return 0;
}
`,
          },
        },
      },
      {
        id: "balance", title: "Fix a load imbalance with a work queue",
        text: `Nine jobs in <code>balance.c</code> cost 60, 10, 10, 10, 10, 10, 10, 10, 10 ms. The program gives each thread a fixed block of jobs (static assignment), so with 2 threads thread 0 does 100 ms of work and thread 1 only 40. Switch to dynamic assignment: threads repeatedly take the next job number under a mutex. Elapsed time with 2 threads must drop to 80 ms or less and with 3 threads to 65 ms or less.`,
        files: {
          "balance.c": C`#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <time.h>
#include <pthread.h>

#define JOBS 9
#define MAXT 8

int cost_ms[JOBS] = {60, 10, 10, 10, 10, 10, 10, 10, 10};
int T;
int next_job = 0;
long done = 0, checksum = 0;
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

double now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec * 1000.0 + ts.tv_nsec / 1e6;
}

void run_job(int j) {
    usleep(cost_ms[j] * 1000);
    pthread_mutex_lock(&lock);
    done++;
    checksum += j;
    pthread_mutex_unlock(&lock);
}

void *worker(void *arg) {
    long id = (long)arg;
    int per = (JOBS + T - 1) / T;
    int j;
    for (j = id * per; j < (id + 1) * per && j < JOBS; j++) {
        run_job(j);
    }
    return NULL;
}

int main(int argc, char **argv) {
    pthread_t tid[MAXT];
    long k;
    double start, elapsed;
    T = atoi(argv[1]);
    start = now_ms();
    for (k = 0; k < T; k++) {
        pthread_create(&tid[k], NULL, worker, (void *)k);
    }
    for (k = 0; k < T; k++) {
        pthread_join(tid[k], NULL);
    }
    elapsed = now_ms() - start;
    printf("jobs=%ld checksum=%ld elapsed=%.0f ms\n", done, checksum, elapsed);
    return 0;
}
`,
        },
        hint: `Each worker loops: lock, <code>j = next_job++</code>, unlock, break if <code>j &gt;= JOBS</code>, otherwise <code>run_job(j)</code>.`,
        check: (sh, w) => {
          return [[2, 80], [3, 65]].every(([T, lim]) => {
            const r = R(w, "balance.c", { args: A(T) });
            const m = /^jobs=(\d+) checksum=(\d+) elapsed=(\d+) ms$/m.exec(r.out);
            return !!m && r.status === 0 && +m[1] === 9 && +m[2] === 36 && +m[3] <= lim && +m[3] >= 55;
          });
        },
        solution: {
          files: {
            "balance.c": C`#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <time.h>
#include <pthread.h>

#define JOBS 9
#define MAXT 8

int cost_ms[JOBS] = {60, 10, 10, 10, 10, 10, 10, 10, 10};
int T;
int next_job = 0;
long done = 0, checksum = 0;
pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

double now_ms(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec * 1000.0 + ts.tv_nsec / 1e6;
}

void run_job(int j) {
    usleep(cost_ms[j] * 1000);
    pthread_mutex_lock(&lock);
    done++;
    checksum += j;
    pthread_mutex_unlock(&lock);
}

void *worker(void *arg) {
    int j;
    for (;;) {
        pthread_mutex_lock(&lock);
        j = next_job++;
        pthread_mutex_unlock(&lock);
        if (j >= JOBS) {
            break;
        }
        run_job(j);
    }
    return NULL;
}

int main(int argc, char **argv) {
    pthread_t tid[MAXT];
    long k;
    double start, elapsed;
    T = atoi(argv[1]);
    start = now_ms();
    for (k = 0; k < T; k++) {
        pthread_create(&tid[k], NULL, worker, (void *)k);
    }
    for (k = 0; k < T; k++) {
        pthread_join(tid[k], NULL);
    }
    elapsed = now_ms() - start;
    printf("jobs=%ld checksum=%ld elapsed=%.0f ms\n", done, checksum, elapsed);
    return 0;
}
`,
          },
        },
      },
      {
        id: "pool", title: "Build a thread pool",
        text: `<code>pool.c</code> has a work queue and a <code>pool_submit</code>, but the workers return immediately and <code>pool_shutdown</code> does not stop them. Write <code>worker</code> (loop: lock; while the queue is empty and the pool is not stopping, <code>pthread_cond_wait</code>; if empty and stopping, leave; otherwise take a work item, unlock, run it) and <code>pool_shutdown</code> (set <code>stop</code>, broadcast, join all workers). All 10 results must be correct, and with 4 workers more than one worker must have handled tasks.`,
        files: {
          "pool.c": C`#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <pthread.h>

#define QSIZE 32
#define MAXW 8
#define TASKS 10

typedef struct {
    void (*action)(void *);
    void *arg;
} workitem_t;

typedef struct {
    workitem_t queue[QSIZE];
    int head, tail, count;
    int stop;
    int nworkers;
    int handled[MAXW];
    pthread_t threads[MAXW];
    pthread_mutex_t lock;
    pthread_cond_t not_empty;
} threadpool_t;

threadpool_t pool;

void *worker(void *arg) {
    long idx = (long)arg;
    /* TODO: loop taking work items from pool.queue until the pool is stopped and the queue is empty */
    return NULL;
}

void pool_init(int n) {
    long i;
    pool.head = pool.tail = pool.count = 0;
    pool.stop = 0;
    pool.nworkers = n;
    pthread_mutex_init(&pool.lock, NULL);
    pthread_cond_init(&pool.not_empty, NULL);
    for (i = 0; i < n; i++) {
        pool.handled[i] = 0;
        pthread_create(&pool.threads[i], NULL, worker, (void *)i);
    }
}

void pool_submit(void (*action)(void *), void *arg) {
    pthread_mutex_lock(&pool.lock);
    pool.queue[pool.tail].action = action;
    pool.queue[pool.tail].arg = arg;
    pool.tail = (pool.tail + 1) % QSIZE;
    pool.count++;
    pthread_cond_signal(&pool.not_empty);
    pthread_mutex_unlock(&pool.lock);
}

void pool_shutdown(void) {
    int i;
    /* TODO: set stop and wake every worker */
    for (i = 0; i < pool.nworkers; i++) {
        pthread_join(pool.threads[i], NULL);
    }
}

int ids[TASKS];
long result[TASKS];

void task(void *arg) {
    int i = *(int *)arg;
    usleep(1000);
    result[i] = (long)i * i;
}

int main(int argc, char **argv) {
    int i, used = 0;
    pool_init(atoi(argv[1]));
    for (i = 0; i < TASKS; i++) {
        ids[i] = i;
        pool_submit(task, &ids[i]);
    }
    pool_shutdown();
    for (i = 0; i < TASKS; i++) {
        printf("result[%d] = %ld\n", i, result[i]);
    }
    for (i = 0; i < pool.nworkers; i++) {
        if (pool.handled[i] > 0) used++;
    }
    printf("workers used: %d\n", used);
    return 0;
}
`,
        },
        hint: `The condition wait must be in a <code>while</code> loop and use the pool's own lock. Increment <code>pool.handled[idx]</code> while holding the lock.`,
        check: (sh, w) => {
          const s = code(w, "pool.c");
          if (!/pthread_cond_wait/.test(s) || !/pthread_cond_broadcast/.test(s)) return false;
          let e = "";
          for (let i = 0; i < 10; i++) e += `result[${i}] = ${i * i}\n`;
          return [[4, null], [1, 1]].every(([n, exact]) => sweep(w, "pool.c", A(n), 3).every(r => {
            const m = /workers used: (\d+)\n$/.exec(r.out);
            if (r.status !== 0 || !m || !r.out.startsWith(e)) return false;
            return exact ? +m[1] === exact : (+m[1] >= 2 && +m[1] <= 4);
          }));
        },
        solution: {
          files: {
            "pool.c": C`#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <pthread.h>

#define QSIZE 32
#define MAXW 8
#define TASKS 10

typedef struct {
    void (*action)(void *);
    void *arg;
} workitem_t;

typedef struct {
    workitem_t queue[QSIZE];
    int head, tail, count;
    int stop;
    int nworkers;
    int handled[MAXW];
    pthread_t threads[MAXW];
    pthread_mutex_t lock;
    pthread_cond_t not_empty;
} threadpool_t;

threadpool_t pool;

void *worker(void *arg) {
    long idx = (long)arg;
    workitem_t w;
    for (;;) {
        pthread_mutex_lock(&pool.lock);
        while (pool.count == 0 && !pool.stop) {
            pthread_cond_wait(&pool.not_empty, &pool.lock);
        }
        if (pool.count == 0 && pool.stop) {
            pthread_mutex_unlock(&pool.lock);
            break;
        }
        w = pool.queue[pool.head];
        pool.head = (pool.head + 1) % QSIZE;
        pool.count--;
        pool.handled[idx]++;
        pthread_mutex_unlock(&pool.lock);
        w.action(w.arg);
    }
    return NULL;
}

void pool_init(int n) {
    long i;
    pool.head = pool.tail = pool.count = 0;
    pool.stop = 0;
    pool.nworkers = n;
    pthread_mutex_init(&pool.lock, NULL);
    pthread_cond_init(&pool.not_empty, NULL);
    for (i = 0; i < n; i++) {
        pool.handled[i] = 0;
        pthread_create(&pool.threads[i], NULL, worker, (void *)i);
    }
}

void pool_submit(void (*action)(void *), void *arg) {
    pthread_mutex_lock(&pool.lock);
    pool.queue[pool.tail].action = action;
    pool.queue[pool.tail].arg = arg;
    pool.tail = (pool.tail + 1) % QSIZE;
    pool.count++;
    pthread_cond_signal(&pool.not_empty);
    pthread_mutex_unlock(&pool.lock);
}

void pool_shutdown(void) {
    int i;
    pthread_mutex_lock(&pool.lock);
    pool.stop = 1;
    pthread_cond_broadcast(&pool.not_empty);
    pthread_mutex_unlock(&pool.lock);
    for (i = 0; i < pool.nworkers; i++) {
        pthread_join(pool.threads[i], NULL);
    }
}

int ids[TASKS];
long result[TASKS];

void task(void *arg) {
    int i = *(int *)arg;
    usleep(1000);
    result[i] = (long)i * i;
}

int main(int argc, char **argv) {
    int i, used = 0;
    pool_init(atoi(argv[1]));
    for (i = 0; i < TASKS; i++) {
        ids[i] = i;
        pool_submit(task, &ids[i]);
    }
    pool_shutdown();
    for (i = 0; i < TASKS; i++) {
        printf("result[%d] = %ld\n", i, result[i]);
    }
    for (i = 0; i < pool.nworkers; i++) {
        if (pool.handled[i] > 0) used++;
    }
    printf("workers used: %d\n", used);
    return 0;
}
`,
          },
        },
      },
      {
        id: "padding", title: "Pad the private sums (false sharing)",
        text: `<code>padding.c</code> keeps one private sum per thread in an array of <code>struct padded_int</code>. Pad the struct to 64 bytes (a typical cache line) and finish the thread function so each thread adds its slice into <code>private_sum[id].value</code>. It prints <code>sizeof(struct padded_int) = 64</code> and the total <code>sum = 5500</code> for any thread count that divides 1000.`,
        files: {
          "padding.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define N 1000
#define MAXT 8

int array[N];
int T;

struct padded_int {
    unsigned long long value;
    /* TODO: add padding so the struct is 64 bytes */
};

struct padded_int private_sum[MAXT];

void *tfunc(void *arg) {
    long id = (long)arg;
    int per = N / T;
    int start = id * per, i;
    /* TODO: add array[start .. start+per) into private_sum[id].value */
    return NULL;
}

int main(int argc, char **argv) {
    pthread_t tid[MAXT];
    unsigned long long sum = 0;
    long k;
    int i;
    T = atoi(argv[1]);
    for (i = 0; i < N; i++) {
        array[i] = i % 10 + 1;
    }
    for (k = 0; k < T; k++) {
        private_sum[k].value = 0;
        pthread_create(&tid[k], NULL, tfunc, (void *)k);
    }
    for (k = 0; k < T; k++) {
        pthread_join(tid[k], NULL);
        sum = sum + private_sum[k].value;
    }
    printf("sizeof(struct padded_int) = %d\n", (int)sizeof(struct padded_int));
    printf("sum = %llu\n", sum);
    return 0;
}
`,
        },
        hint: `<code>char padding[56];</code> after the 8 byte value gives 64.`,
        check: (sh, w) => [1, 4, 8].every(T => {
          const r = R(w, "padding.c", { args: A(T) });
          return r.status === 0 && r.out === "sizeof(struct padded_int) = 64\nsum = 5500\n";
        }),
        solution: {
          files: {
            "padding.c": C`#include <stdio.h>
#include <stdlib.h>
#include <pthread.h>

#define N 1000
#define MAXT 8

int array[N];
int T;

struct padded_int {
    unsigned long long value;
    char padding[56];
};

struct padded_int private_sum[MAXT];

void *tfunc(void *arg) {
    long id = (long)arg;
    int per = N / T;
    int start = id * per, i;
    for (i = start; i < start + per; i++) {
        private_sum[id].value = private_sum[id].value + array[i];
    }
    return NULL;
}

int main(int argc, char **argv) {
    pthread_t tid[MAXT];
    unsigned long long sum = 0;
    long k;
    int i;
    T = atoi(argv[1]);
    for (i = 0; i < N; i++) {
        array[i] = i % 10 + 1;
    }
    for (k = 0; k < T; k++) {
        private_sum[k].value = 0;
        pthread_create(&tid[k], NULL, tfunc, (void *)k);
    }
    for (k = 0; k < T; k++) {
        pthread_join(tid[k], NULL);
        sum = sum + private_sum[k].value;
    }
    printf("sizeof(struct padded_int) = %d\n", (int)sizeof(struct padded_int));
    printf("sum = %llu\n", sum);
    return 0;
}
`,
          },
        },
      },
    ],
    notes: [
      H("Limits to performance scalability"),
      P(`Not all programs are "embarrassingly" parallel. A program has sequential parts and parallel parts. The sequential part cannot be parallelised because of <b>data dependencies</b>. In the lecture's example:`),
      CODE(C`
a = b + c;                   // 1
d = a + 1;                   // 2
e = d + a;                   // 3
for (k = 0; k < e; k++)      // 4
    M[k] = 1;                // 5
`),
      P(`Lines 1 to 3 depend on each other (2 needs a, 3 needs d and a), so they run in order. Lines 4 and 5 are a loop whose iterations are independent: the unrolled iterations k = 0, 1, ..., e-1 can all run in parallel.`),
      H("Amdahl's law"),
      NOTE(`The performance improvement to be gained from some faster mode of execution is limited by the fraction of the time that the faster mode can be used.`),
      P(`Here the faster mode is program parallelisation, so the potential speedup is defined by the fraction of the code that can be parallelised. Worked example: a program takes 25 s sequential, 50 s parallelisable, 25 s sequential again (100 s total). Use 5 threads for the parallel part: it takes 10 s, so the new time is 25 + 10 + 25 = 60 s.`),
      P(`Speedup = old running time / new running time = 100 / 60 = 1.67. If the parallel part dropped to 0 s the best possible speedup would be 100 / 50 = 2. The sequential part limits the speedup.`),
      H("The maths"),
      P(`Let p be the fraction of work that can be parallelised and n the number of threads running in parallel.`),
      CODE(C`
new_running_time = (1 - p) * old_running_time + (p * old_running_time) / n

speedup = old_running_time / new_running_time
        = 1 / ((1 - p) + p / n)
`, "text"),
      TABLE(["Case", "p", "n", "speedup"], [
        ["Embarrassingly sequential", "0", "any", "1 / (1 + 0) = 1, no speedup"],
        ["Embarrassingly parallel", "1", "n", "1 / (0 + 1/n) = n, the cores give the speedup"],
        ["Example 3", "0.75", "8", "1 / (0.25 + 0.75/8) = 1 / 0.34375 = 2.91"],
        ["Example 4", "0.75", "infinity", "1 / 0.25 = 4, the upper bound when 25 percent cannot be parallelised"],
      ]),
      NOTE(`<b>Correction:</b> the slide for example 3 shows the denominator as 0.75/10. With n = 8 threads it is 0.75/8, which gives 2.91 (0.75/10 would give 3.08).`),
      P(`As n goes to infinity the speedup becomes 1 / (1 - p). Parallel programming pays off for programs with a large parallelisable part.`),
      DIAGRAM("speedup-curve"),
      H("Efficiency and linear speedup"),
      P(`So far we assumed performance scales directly with the number of threads: double the threads, halve the time. This is <b>linear speedup</b>, the ideal case, and often not reached. In real measurements the curve levels off as cores are added: with the problem size fixed the work per thread shrinks, so thread-creation overhead matters more, and the memory hierarchy and highly contended locks also get in the way.`),
      LIST([
        `<b>Efficiency = speedup / n.</b> An efficiency of 1 means linear speedup (100 percent).`,
        `Efficiency above 1 is <b>super-linear</b> speedup. It can happen because of registers and caches, e.g. each thread's data now fits in its cache.`,
      ]),
      H("Granularity and load balancing"),
      P(`<b>Granularity of parallelism</b> is the frequency of interaction between threads.`),
      TABLE(["Fine-grained", "Coarse-grained"], [
        ["Small amount of work between communication or synchronisation", "Large amount of work between synchronisation"],
        ["Low computation to communication ratio", "High computation to communication ratio"],
        ["High synchronisation overhead", "Low synchronisation overhead"],
        ["Less opportunity for performance improvement", "More opportunity for improvement, but harder to load-balance"],
      ]),
      P(`<b>Load imbalance</b> means work is not evenly assigned to the cores: threads that finish early must wait for the thread with the most work, which leads to idle time and low processor utilisation. What matters is the assignment of <i>work</i>, not of <i>data</i>.`),
      LIST([
        `<b>Static assignment</b>: decided when the program is written, cannot change at run time, more prone to imbalance.`,
        `<b>Dynamic assignment</b>: decided at run time. The quantum of work must be large enough to amortise the overhead. Example: threads fetch jobs from a work queue. When a thread finishes it simply takes the next item. This is the <i>balance</i> mission.`,
      ]),
      NOTE(`Consider the application of Sobel filters (an image edge detector): each output pixel needs a neighbourhood of input pixels, so it is data parallel, and the rows of the image are natural work items.`),
      H("Measuring performance"),
      P(`Execution time can be measured from start to termination of the program: <b>wallclock time</b> (elapsed time). The shell's <code>time ./a.out</code> prints three numbers on a real machine:`),
      CODE(`real    0m4.159s     elapsed wallclock time
user    0m0.008s     time executed in user mode
sys     0m0.026s     time executed in kernel mode`, "text"),
      LIST([
        `<b>System time</b>: a program asks the kernel for services (file I/O, dynamic memory and so on) through system calls. The time in system calls is counted as system time.`,
        `<b>User time</b>: the rest of the code runs outside the kernel.`,
        `User + system does not equal wallclock time because the program is not running all the time: other programs share the cores and the kernel schedules threads in time slices. Programs get in each other's way, so wallclock time includes time spent running other programs, and the program also waits (for I/O, for locks).`,
      ]),
      LIST([
        `On an unloaded machine, wallclock time is a crude indication. Run the program several times, and remember cold start versus warm start (file system caches, instruction and data caches).`,
        `Wallclock time does not tell where in the program the time goes. <code>gettimeofday()</code> measures wallclock time for specific parts of the program (record a start and a stop time around a loop). <code>clock()</code> is a bit better, because it measures CPU time.`,
        `In this course's simulator use <code>clock_gettime</code>, as in the <i>measure</i> mission. It runs on a virtual clock, so <code>usleep</code> as simulated work gives clean, repeatable numbers.`,
      ]),
      H("Parallel programming: summing an array"),
      P(`We need to know something about the machine. A multicore has a memory hierarchy: registers, L1 cache (per core), L2 cache (shared), then RAM. Main memory is extremely slow compared with the CPU. A cache is a small, fast memory that holds copies of recently used main memory. A <b>cache miss</b> means the data is not in the cache and must be fetched from a lower level.`),
      P(`To sum an array with t threads we divide it into t parts. With 16 elements and t = 4, thread k takes elements 4k to 4k+3.`),
      CODE(C`
int length_per_thread = length / t;
int start = id * length_per_thread;
sum = 0;
for (i = start; i < start + length_per_thread; i++) {
    sum = sum + array[i];
}
`),
      P(`But sum is a <b>shared</b> variable, so access needs mutual exclusion. Putting a lock around every addition means there is no real parallelism, because all threads compete for one resource. The variables sum and the mutex must also be moved across the memory hierarchy (between the cores' caches), which takes time, and there is lock contention and lock/unlock overhead.`),
      CODE(C`
for (i = start; i < start + length_per_thread; i++) {
    pthread_mutex_lock(&m);
    sum = sum + array[i];
    pthread_mutex_unlock(&m);
}
`),
      P(`The fix is the private sum: each thread adds into its own slot, and the partials are combined at the end with a single lock.`),
      CODE(C`
#define t 4
unsigned long long private_sum[4] = {0, ...};
unsigned long long sum = 0;

for (i = start; i < start + length_per_thread; i++) {
    private_sum[id] = private_sum[id] + array[i];
}

pthread_mutex_lock(&m);
sum = sum + private_sum[id];
pthread_mutex_unlock(&m);
`),
      H("Reasoning about performance and false sharing"),
      P(`Measured on an array of 16 million unsigned chars, the private-sum version was surprisingly slow. The 1-thread version was almost as good as sequential (apart from thread creation). With 2 or more threads it got worse, and it only improved slightly at the 9th thread, which brought a new cache line into play. Even then it was no faster than the sequential program.`),
      NOTE(`This is <b>false sharing</b>. The private sums are different variables but they sit next to each other in memory, so they sit in the same <b>cache line</b>. When core 0 writes private_sum[0] its copy of the line is invalidated in core 1's cache, and when core 1 writes private_sum[1] the opposite happens. The line bounces between the cores although the threads never touch each other's variables. A private sum variable is not a private cache line.`),
      P(`The fix is <b>padding</b>: force each private sum into its own cache line.`),
      CODE(C`
struct padded_int {
    unsigned long long value;   // 8 bytes wide
    char padding[56];           // assuming a cache line is 64 bytes
} private_sum[MaxThreads];
`),
      P(`With padding the measured times were: sequential about 62 ms, T=1 77 ms, T=2 39 ms, T=4 22 ms, T=8 16 ms, T=16 16 ms. Two threads are now almost twice as fast as one. (T=16 is no better than 8 because the machine has only 8 hardware threads.) The simulator has no caches, so the <i>padding</i> mission only checks the structure size, but the effect is real hardware behaviour.`),
      H("Performance bottlenecks"),
      LIST([
        `A huge sequential part: Amdahl's law says we cannot gain much.`,
        `A highly contended lock: all threads queue up to enter their critical section.`,
        `High communication overhead with little computation. Communication and synchronisation are overhead due to multiple threads. Sharing of variables includes hidden sharing: mutexes and semaphores are variables too, <code>rand()</code> uses a shared seed (use <code>rand_r()</code> instead), and false sharing of a cache line.`,
        `Poor load balancing: some threads overworked, others idle, processor resources under-used.`,
        `Scalar code: use vector units (SIMD, e.g. SSE) as much as possible.`,
        `Poor data locality. Main memory is slow and caches help only if threads work on their own private data (spatial locality) and touch the same data repeatedly (temporal locality).`,
      ]),
      H("Implementing with threads"),
      LIST([
        `Creating and joining threads takes time. Should you pre-create all threads at the beginning?`,
        `Task parallelism (a thread for foo(), another for bar()): will all tasks finish at the same time? Idle threads waiting for data could be put to better use. Tasks may have equal weight, but the data can vary.`,
        `Data parallelism: what assumptions have you made about the number of available threads? Is the work independent or cooperative?`,
      ]),
      H("Thread pooling"),
      P(`A <b>thread pool</b> is a collection of N threads that perform a general computation task. Objectives: amortise the time cost (create the threads once) by load-balancing smaller workloads, offer an opaque parallel programming construct to help non-parallel programmers (reliable synchronisation and performance, work defined cleanly), and allow tuning by varying N.`),
      DIAGRAM("thread-pool"),
      P(`How is the work distributed among the N threads?`),
      LIST([
        `<b>Push system</b>: an incoming work queue feeds a <i>coordinator</i> that checks each worker's load and assigns each item to a thread-local work queue. Needs a separate coordinator and private queues.`,
        `<b>Pull system</b>: no private queues. An idle worker self-assigns the next item from the shared incoming queue. This is what the <i>pool</i> mission builds.`,
      ]),
      CODE(C`
// basic unit of work
struct _workitem {
    void *(*action)(void *);
    void *arg;
};
typedef struct _workitem workitem_t;

extern threadpool_t *threadpool_init(int max_threads);
extern void threadpool_q_workitem(threadpool_t *tp, void *(*action)(void *), void *arg);
extern void threadpool_barrier(threadpool_t *tp, workitem_t *witem, int witem_count);
`),
      P(`Design questions: creating and destroying the pool, blocking or non-blocking submission, and user synchronisation. A pool separates work from threads, but results are still needed, and multiple work items often come from larger sets of tasks, so you need a way (a barrier, or a wait-for-all call) to know when a batch is finished.`),
      H("Sources of performance loss"),
      P(`Linear speedup frequently cannot be attained, for four reasons. All other sources are special cases of these:`),
      LIST([
        `Overhead that the sequential computation does not pay (thread creation, synchronisation, extra computation, extra memory).`,
        `Non-parallelisable computation (Amdahl).`,
        `Idle processors.`,
        `Contention for resources.`,
      ]),
      LIST([
        `<b>Extra computation</b>: parallel versions nearly always do work the sequential one does not, such as each thread of a gray-scale conversion computing which part of the array it works on, or initialising counters in every thread.`,
        `<b>Extra memory</b>: parallel computations often need more memory (the padding above is a small overhead that improves performance). Applications with a large memory overhead lose performance.`,
        `<b>Redundant computation</b> is a special case of non-parallelisable work: N threads each run <code>for (i = 0; i &lt; k; i++)</code>, so all N increment their private loop variable and test the condition.`,
        `<b>Idle threads</b>, for example while one thread does disk I/O. A thread may be idle for lack of work, waiting for an external event (data from another thread, as in producer-consumer), because of load imbalance (for example a sequential section running on one core while the rest idle), or because it is memory-bound: main memory is very slow and applications with poor locality or large data sets spend hundreds of CPU cycles waiting.`,
      ]),
      H("Memory"),
      P(`Machine-level memory management matters for performance. Look up the memory instruction access pattern and data access pattern (sequential versus random access): sequential access works well with caches and prefetching, random access defeats them.`),
      QUIZ("f2-q1", "A program is 80 percent parallelisable (p = 0.8). What is the best possible speedup however many threads you use?",
        ["4", "5", "8", "Unlimited"], 1,
        `The limit is 1 / (1 - p) = 1 / 0.2 = 5. The 20 percent sequential part cannot be sped up.`),
      QUIZ("f2-q2", "Four threads each update their own element of a long array of counters, and the program runs slower than one thread. What is the most likely cause?",
        ["Deadlock", "False sharing: the counters are in the same cache line", "A mutex that is too large", "The threads are not joined"], 1,
        `Variables that are logically private can still share a cache line, which then bounces between the cores. Padding each counter to its own cache line removes it.`),
    ],
  });
})(typeof window !== "undefined" ? window : globalThis);
