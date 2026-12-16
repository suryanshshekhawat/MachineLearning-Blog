(function (g) {
  "use strict";
  const { P, H, CODE, NOTE, WARN, LIST, HTML, TABLE, QUIZ, STEP, DIAGRAM, REGIONS, PADDING, add, ran, outHas } = g.COURSE;

  const same = (a, b) => a !== null && a !== undefined && a.replace(/\s+$/, "") === b.replace(/\s+$/, "");
  const lines = s => (s || "").split("\n").map(x => x.trim()).filter(Boolean);
  const num = s => parseInt(String(s || "").trim(), 10);

  /* ------------------------------------------------------------------ u1 */
  add({
    id: "u1", slug: "unix", title: "The Unix idea and the terminal", ref: "Tutorial 1, Lecture 1",
    brief: [
      P("Linux belongs to the Unix family of operating systems. Its design philosophy is to build small, well-defined programs that work well together. Each program does one thing well, programs cooperate, and text streams are the universal interface between them."),
      P("Two ideas carry the whole course. Everything in Unix is either a <b>file</b> (any collection of data, even a device) or a <b>process</b> (a program that is currently running). The <b>kernel</b> is the master control program that starts and stops programs and talks to the hardware for them."),
      DIAGRAM("unix-layers"),
      P("You drive the machine through the <b>shell</b>, a text interface. The shell used here is bash. The prompt <code>user:~$</code> means you are a normal user (<code>$</code>) standing in your home directory (<code>~</code>). Try the terminal on the right."),
      CODE(`
$ echo Hello
Hello
$ date
`, "sh"),
    ],
    missions: [
      {
        id: "hello", title: "Say hello",
        text: "Print the word <code>Hello</code> with <code>echo</code>. The shell splits your line on spaces: the first word is the command and the rest are its arguments.",
        check: (sh, w) => w.ran(/^echo\s+.*hello/i, h => /hello/i.test(h.out)),
        solution: { cmds: ["echo Hello"] },
      },
      {
        id: "which", title: "Where does a command live?",
        text: "Use <code>which</code> to find the program behind <code>echo</code> and save its path into <code>where.txt</code> with <code>&gt;</code>.",
        hint: "<code>which echo</code> prints a path. Redirect it with <code>&gt;</code>.",
        check: (sh, w) => /\/bin\/echo$/.test((w.read("where.txt") || "").trim()),
        solution: { cmds: ["which echo > where.txt"] },
      },
      {
        id: "wild", title: "Wildcards",
        text: "Folder <code>parts</code> holds three text files. Use one <code>cat</code> with the <code>*</code> wildcard to join them into <code>all.txt</code> (without naming each file).",
        files: { "parts/a.txt": "alpha\n", "parts/b.txt": "beta\n", "parts/c.txt": "gamma\n" },
        hint: "<code>cat parts/*.txt &gt; all.txt</code>",
        check: (sh, w) => same(w.read("all.txt"), "alpha\nbeta\ngamma\n") && w.ran(/cat\s.*\*/),
        solution: { cmds: ["cat parts/*.txt > all.txt"] },
      },
      {
        id: "files", title: "Devices and the CPU are files",
        text: "Save the list of devices (<code>ls /dev</code>) into <code>devices.txt</code>, and the line of <code>/proc/cpuinfo</code> that names the processor (<code>model name</code>) into <code>cpu.txt</code>.",
        hint: "<code>grep \"model name\" /proc/cpuinfo</code> prints just that line.",
        check: (sh, w) => /\bnull\b/.test(w.read("devices.txt") || "") && /\bsda\b/.test(w.read("devices.txt") || "") && /model name/.test(w.read("cpu.txt") || ""),
        solution: { cmds: ["ls /dev > devices.txt", "grep \"model name\" /proc/cpuinfo > cpu.txt"] },
      },
      {
        id: "tools", title: "Small tools, combined",
        text: "Count how many programs live in <code>/usr/bin</code> by connecting <code>ls</code> to <code>wc -l</code> with a pipe. Save the number into <code>count.txt</code>.",
        check: (sh, w) => { const want = num(w.sh("ls /usr/bin | wc -l").out); return want > 0 && num(w.read("count.txt")) === want; },
        solution: { cmds: ["ls /usr/bin | wc -l > count.txt"] },
      },
    ],
    notes: [
      H("Linux and the Unix philosophy"),
      P("Linux is a family of operating systems. The philosophy behind it is to design small, well-defined programs that work well together:"),
      LIST([
        "Write programs that do one thing and do it well.",
        "Write programs to work together.",
        "Write programs to handle text streams, because that is the universal interface.",
      ]),
      P("Everything in Unix is either a file or a process. A <b>file</b> is any collection of data, and even a device can be treated as a file. A <b>process</b> is a program that is currently being executed."),
      H("The kernel"),
      P("The Unix kernel is a master control program that handles low-level tasks such as starting and stopping programs. User programs never touch the hardware directly: they ask the kernel."),
      DIAGRAM("unix-layers", "Hardware, kernel, shell and programs."),
      H("Terminal basics"),
      TABLE(["Keys", "Effect"], [
        ["<kbd>Ctrl</kbd>+<kbd>C</kbd>", "terminates the currently running program"],
        ["<kbd>Ctrl</kbd>+<kbd>D</kbd>", "sends EOF (end of input) to the running program"],
        ["<kbd>Ctrl</kbd>+<kbd>A</kbd>", "moves the cursor to the beginning of the prompt"],
        ["<kbd>Ctrl</kbd>+<kbd>E</kbd>", "moves the cursor to the end of the prompt"],
        ["<kbd>Tab</kbd>", "completes a file or command name (very useful)"],
        ["<kbd>Up</kbd> / <kbd>Down</kbd>", "step through earlier commands (<code>history</code> lists them)"],
      ]),
      H("Wildcards"),
      P("The special character <code>*</code> refers to a category of files. The shell expands it into the matching names before the command runs."),
      CODE(`
$ cat a.txt b.txt c.txt
$ cat *.txt
$ cat *
`, "sh"),
      P("<code>?</code> matches exactly one character, so <code>cat ?.txt</code> matches <code>a.txt</code> but not <code>todo.txt</code>."),
      H("The shell"),
      LIST([
        "A textual interface that lets you communicate with the computer.",
        "It gives more control than simple graphical, voice, AR or VR interfaces.",
        "There are many shells. <b>bash</b> is short for Bourne Again SHell.",
        "bash is a Turing complete language all by itself (variables, conditionals, loops).",
      ]),
      P("When a terminal starts, the prompt reads <code>user:~$</code>. The <code>$</code> means you are not the root user, and <code>~</code> is short for your home directory."),
      NOTE("The root user is the most powerful user. You normally do not log in as root, so that you cannot accidentally break or delete important files. <code>sudo</code> lets you act as the \"super doer\" for one command. The practice terminal here has no root, so <code>sudo</code> refuses."),
      H("The first commands"),
      TABLE(["Command", "What it does"], [
        ["<code>date</code>", "prints the date and time, for example <code>Fri 10 Jan 2020 11:49:31 AM EST</code>"],
        ["<code>echo Hello</code>", "prints <code>Hello</code>"],
        ["<code>echo $PATH</code>", "prints the special variable <code>PATH</code>, the directories the shell searches for programs"],
        ["<code>which echo</code>", "says which directory in <code>PATH</code> holds the program <code>echo</code>"],
        ["<code>man ls</code>, <code>man man</code>", "open the manual page of a command (<kbd>q</kbd> quits). <code>man ascii</code> shows the ASCII table and <code>man 2 open</code> picks section 2 of the manual"],
        ["<code>xdg-open newfile.txt</code>", "opens a file with the default desktop application (a no-op in this simulator)"],
        ["<code>lsblk</code>", "lists block devices such as disks and their partitions"],
        ["<code>ps -A | grep name</code>", "lists all processes and keeps only those whose line contains <code>name</code>"],
      ]),
      NOTE("The shell parses a command by splitting the line on whitespace. The first word is the command and the other words are arguments. That is why <code>echo   a   b</code> prints <code>a b</code>."),
      NOTE("On macOS and Linux, <code>/</code> is the root of the entire file system. On Windows, <code>/</code> would just be the root of each disk (for example <code>C:\\</code>)."),
      H("Flags"),
      P("Most commands accept flags (words starting with <code>-</code>), sometimes with values. Flags modify the behaviour of the command, for example <code>ls -l /home</code>. Using a command with <code>-h</code> or <code>--help</code> usually prints help."),
      NOTE("<b>Correction:</b> the notes say <code>ls -l</code> shows the date and time of <i>creation</i>. It shows the last <i>modification</i> time. Unix does not keep a creation time in the classic listing."),
      H("Everything is a file"),
      P("In a Unix system all connected devices can be thought of as files. <code>ls /dev</code> shows the devices. The kernel also publishes information as files under <code>/proc</code>: <code>cat /proc/cpuinfo</code> shows information about the processor."),
      NOTE("<b>Correction:</b> the notes write <code>cd /proc/</code> then <code>cpu-info</code>. The file is called <code>cpuinfo</code>, and you read it with <code>cat</code>, not by typing its name: <code>cat /proc/cpuinfo</code>."),
      CODE(`
$ ls /dev
$ cat /proc/cpuinfo
processor	: 0
model name	: Example CPU @ 2.60GHz
cpu cores	: 2
`, "sh"),
      QUIZ("u1-q1", "Which statement matches the Unix philosophy?",
        ["One large program should handle every task", "Small programs that each do one thing and pass text to each other", "Every program should have its own file format", "Programs should talk to the hardware directly"], 1,
        "The design is built from small tools that read and write text streams, which is why pipes are so powerful."),
      QUIZ("u1-q2", "You type cat * in a folder containing a.txt, b.txt and c.txt. What does cat actually receive?",
        ["The single argument *", "The three names a.txt b.txt c.txt", "Nothing: * is an error", "Only the first file"], 1,
        "The shell expands the wildcard into the matching file names before it starts the program (cat knows nothing about *)."),
    ],
  });

  /* ------------------------------------------------------------------ u2 */
  add({
    id: "u2", slug: "paths", title: "Paths and the filesystem", ref: "Tutorial 1, Lecture 1",
    brief: [
      P("All files hang off a single tree whose root is <code>/</code>. An <b>absolute path</b> starts with <code>/</code> and works from anywhere. A <b>relative path</b> starts from where you are now. <code>.</code> is the current directory, <code>..</code> is the parent, and <code>~</code> is your home."),
      DIAGRAM("fs-tree"),
      CODE(`
$ pwd
/home/user/work/paths
$ cd ~/documents
$ ls
a.txt  b.txt  c.txt  todo.txt
`, "sh"),
      P("Use <code>pwd</code> to see where you are, <code>ls</code> (with <code>-l</code> and <code>-a</code>) to look around, and <code>cd</code> to move. Hidden files start with a dot and only show up with <code>ls -a</code>."),
    ],
    missions: [
      {
        id: "tree", title: "Grow a directory tree",
        text: "Create <code>project/src</code>, <code>project/docs</code> and <code>project/tests</code> in the workspace. One <code>mkdir -p</code> can do it.",
        check: (sh, w) => ["project/src", "project/docs", "project/tests"].every(d => w.isDir(d)),
        solution: { cmds: ["mkdir -p project/src project/docs project/tests"] },
      },
      {
        id: "relative", title: "Navigate with relative paths",
        text: "Go into <code>maze/left/deeper</code>. From there, use a relative path starting with <code>../..</code> to write your current directory (<code>pwd</code>) into <code>maze/here.txt</code>.",
        files: { "maze/left/deeper/note.txt": "turn back\n", "maze/right/key.txt": "KEY-7731\n", "maze/.hidden": "code: 4721\n" },
        hint: "<code>cd maze/left/deeper</code>, then <code>pwd &gt; ../../here.txt</code>.",
        check: (sh, w) => same(w.read("maze/here.txt"), w.dir + "/maze/left/deeper\n"),
        solution: { cmds: ["cd maze/left/deeper", "pwd > ../../here.txt"] },
      },
      {
        id: "dotdot", title: "Fetch a file from a sibling folder",
        text: "Standing inside <code>maze/left/deeper</code>, copy <code>maze/right/key.txt</code> into the folder you are in, using a relative path that climbs with <code>..</code>.",
        check: (sh, w) => same(w.read("maze/left/deeper/key.txt"), "KEY-7731\n") && w.exists("maze/right/key.txt"),
        solution: { cmds: ["cd maze/left/deeper", "cp ../../right/key.txt ."] },
      },
      {
        id: "hidden", title: "Find the hidden file",
        text: "There is a hidden file inside <code>maze</code>. List the folder with <code>ls -a</code>, then save the file's contents into <code>code.txt</code> in the workspace.",
        check: (sh, w) => /4721/.test(w.read("code.txt") || "") && w.ran(/\bls\b.*\s-\w*a/),
        solution: { cmds: ["ls -a maze", "cat maze/.hidden > code.txt"] },
      },
      {
        id: "root", title: "A tour of the root",
        text: "Save a listing of the top-level directory (<code>/</code>) into <code>root.txt</code>. It should show <code>home</code>, <code>bin</code>, <code>dev</code>, <code>etc</code>, <code>proc</code> and <code>usr</code>.",
        check: (sh, w) => { const t = (w.read("root.txt") || "").split(/\s+/); return ["home", "bin", "dev", "etc", "proc", "usr", "tmp", "lib", "boot"].every(d => t.includes(d)); },
        solution: { cmds: ["ls / > root.txt"] },
      },
      {
        id: "long", title: "The long listing",
        text: "Save the long listing (<code>ls -l</code>) of <code>~/documents</code> into <code>listing.txt</code>. It shows permissions, owner, size and date.",
        check: (sh, w) => { const t = w.read("listing.txt") || ""; return /todo\.txt/.test(t) && /-rw-r--r--/.test(t); },
        solution: { cmds: ["ls -l ~/documents > listing.txt"] },
      },
    ],
    notes: [
      H("Paths"),
      P("On macOS and Linux the path <code>/</code> is the root of the entire file system. On Windows the path <code>/</code> is just the root of each disk (for example <code>C:\\</code>)."),
      TABLE(["Symbol", "Meaning"], [
        ["<code>/</code>", "the root directory (and the separator between directories)"],
        ["<code>.</code>", "the current directory"],
        ["<code>..</code>", "the parent directory"],
        ["<code>~</code>", "your home directory"],
        ["absolute path", "starts with <code>/</code>, for example <code>/home/user/documents</code>"],
        ["relative path", "does not start with <code>/</code>, it is read from the current directory"],
      ]),
      NOTE("<b>Correction:</b> the notes say relative paths start with <code>./</code>. They do not have to. <code>documents/a.txt</code>, <code>./documents/a.txt</code> and <code>../user/documents/a.txt</code> are all relative paths. The <code>./</code> is only needed to run a program in the current directory (<code>./myscript.sh</code>) because <code>.</code> is not in <code>PATH</code>."),
      H("Moving around and looking"),
      CODE(`
$ cd new            change directory (here: into new)
$ pwd               print the working directory
$ ls                list the directory
$ ls -l /home       long listing: permissions, owner, size, date
$ ls -a             show hidden files too (names starting with a dot)
$ ls -h             with -l, sizes like 4.0K instead of bytes
`, "sh"),
      P("<code>ls -l</code> is very useful: it shows the permissions, the number of links, the owner, the size, the last modification time and the name. A first character <code>d</code> marks a directory, and <code>-</code> a regular file."),
      CODE(`
-rw-r--r-- 1 user user 15 Jan 10 11:49 todo.txt
drwxr-xr-x 2 user user  0 Jan 10 11:49 documents
`, "text"),
      H("Making things"),
      CODE(`
$ mkdir new             create a directory
$ mkdir -p a/b/c        create the whole chain, no error if it exists
$ touch newfile.txt     create an empty file (or update its time)
`, "sh"),
      H("The UNIX filesystem"),
      P("The root directory contains many subdirectories. The standard layout (the Filesystem Hierarchy Standard) is:"),
      DIAGRAM("fs-tree", "The top of the tree."),
      TABLE(["Directory", "Holds"], [
        ["<code>/home</code>", "the home directory of each user (documents, downloads, desktop, ...)"],
        ["<code>/bin</code>", "binary executables that run most of the processes on the system"],
        ["<code>/boot</code>", "files for starting the machine. It is a separate boot partition, not just a directory (check with <code>lsblk</code>)"],
        ["<code>/lib</code>", "common shared libraries and kernel modules, such as firmware and cryptographic functions"],
        ["<code>/dev</code>", "the devices folder: files that communicate between the operating system and connected devices"],
        ["<code>/proc</code>", "files that expose live information about the kernel and processes, for example <code>/proc/cpuinfo</code>"],
        ["<code>/usr</code>", "most installed programs, libraries and shared data (<code>/usr/bin</code>, <code>/usr/share/dict/words</code>)"],
        ["<code>/etc</code>", "system configuration files"],
        ["<code>/tmp</code>", "temporary files that may be deleted at any time"],
      ]),
      P("Because devices are files, <code>ls /dev</code> lists everything attached to the machine, from terminals (<code>tty</code>) to disks (<code>sda</code>) and the black hole <code>null</code>."),
      WARN("A directory that holds your files is not the same thing as a partition. <code>lsblk</code> lists the disks and partitions behind the tree."),
      QUIZ("u2-q1", "You are in /home/user/documents. Which command goes to /home/user/pictures?",
        ["cd pictures", "cd ../pictures", "cd ./pictures", "cd /pictures"], 1,
        "pictures is a sibling of documents, so climb to the parent with .. and go down again. cd pictures and cd ./pictures look inside documents, and /pictures is a path from the root."),
      QUIZ("u2-q2", "Which of these is an absolute path?",
        ["documents/a.txt", "./a.txt", "~/documents/a.txt", "../a.txt"], 2,
        "The shell expands ~ to /home/user, so ~/documents/a.txt becomes a path starting at the root. The others start from the current directory."),
    ],
  });

  /* ------------------------------------------------------------------ u3 */
  add({
    id: "u3", slug: "files", title: "Working with files", ref: "Tutorial 1",
    brief: [
      P("The core file commands are <code>mkdir</code>, <code>touch</code>, <code>cp</code>, <code>mv</code>, <code>rm</code> and <code>chmod</code>. <code>cp</code> copies (add <code>-r</code> for folders), and <code>mv</code> both moves and renames. <code>rm</code> deletes for good: there is no trash can in the terminal."),
      CODE(`
$ cp /usr/share/dict/words ~/documents
$ mv DS1234.jpg photo.jpg
$ mv photo.jpg ~/pictures
$ rm -rf ~/pictures
`, "sh"),
      P("To read files use <code>cat</code>, <code>head</code>, <code>tail</code> and <code>wc</code>. <code>chmod</code> changes permissions (read, write, execute) for the owner, group and others. Always check what a wildcard will match before you pair it with <code>rm</code>."),
    ],
    missions: [
      {
        id: "organise", title: "Tidy the inbox",
        text: "In <code>inbox</code>, create a folder <code>photos</code>, move both <code>.jpg</code> files into it, and rename <code>essay.txt</code> to <code>report.txt</code>. Leave <code>notes.txt</code> alone.",
        files: { "inbox/DS1234.jpg": "JFIF-1", "inbox/DS1235.jpg": "JFIF-2", "inbox/essay.txt": "my essay\n", "inbox/notes.txt": "keep me\n" },
        check: (sh, w) => w.isDir("inbox/photos") && w.exists("inbox/photos/DS1234.jpg") && w.exists("inbox/photos/DS1235.jpg") &&
          !w.exists("inbox/DS1234.jpg") && !w.exists("inbox/DS1235.jpg") && same(w.read("inbox/report.txt"), "my essay\n") && !w.exists("inbox/essay.txt") && w.exists("inbox/notes.txt"),
        solution: { cmds: ["cd inbox", "mkdir photos", "mv *.jpg photos", "mv essay.txt report.txt"] },
      },
      {
        id: "copy", title: "Copy a file and a folder",
        text: "Copy <code>/usr/share/dict/words</code> into the workspace as <code>dict.txt</code>, and copy the whole folder <code>template</code> to a new folder <code>backup</code>.",
        files: { "template/index.txt": "index\n", "template/css/style.txt": "body\n" },
        check: (sh, w) => w.read("dict.txt") !== null && w.read("dict.txt") === w.read("/usr/share/dict/words") &&
          same(w.read("backup/index.txt"), "index\n") && same(w.read("backup/css/style.txt"), "body\n") && w.isDir("template"),
        solution: { cmds: ["cp /usr/share/dict/words dict.txt", "cp -r template backup"] },
      },
      {
        id: "chmod", title: "Permissions",
        text: "<code>run.sh</code> will not run because it is not executable. Make it executable for its owner only (<code>u+x</code>) and run it. Then make <code>secret.txt</code> readable and writable by its owner and nobody else (octal <code>600</code>).",
        files: { "run.sh": "#!/bin/bash\necho it works\n", "secret.txt": "hunter2\n" },
        hint: "<code>chmod u+x run.sh</code> and <code>chmod 600 secret.txt</code>. Check with <code>ls -l</code>.",
        check: (sh, w) => w.mode("run.sh") === 0o744 && w.mode("secret.txt") === 0o600 && w.sh("./run.sh").out.trim() === "it works",
        solution: { cmds: ["chmod u+x run.sh", "chmod 600 secret.txt", "./run.sh"] },
      },
      {
        id: "find", title: "Find all the logs",
        text: "Folder <code>app</code> has logs scattered at different depths. Use <code>find</code> to list every <code>.log</code> file and save the result into <code>logs.txt</code>.",
        files: { "app/a.log": "1\n", "app/readme.txt": "r\n", "app/sub/b.log": "2\n", "app/sub/d.txt": "d\n", "app/sub/deep/c.log": "3\n" },
        hint: "<code>find app -name \"*.log\"</code>: quote the pattern so that find, not the shell, expands it.",
        check: (sh, w) => { const t = lines(w.read("logs.txt")).map(x => x.split("/").pop()).sort(); return t.length === 3 && t.join(",") === "a.log,b.log,c.log"; },
        solution: { cmds: ["find app -name \"*.log\" > logs.txt"] },
      },
      {
        id: "rm", title: "Clean up carefully",
        text: "Delete the folder <code>junk</code> with everything inside it, and the file <code>temp.txt</code>. <code>keep.txt</code> must survive.",
        files: { "junk/tmp1.txt": "x\n", "junk/sub/tmp2.txt": "y\n", "temp.txt": "t\n", "keep.txt": "important\n" },
        check: (sh, w) => !w.exists("junk") && !w.exists("temp.txt") && same(w.read("keep.txt"), "important\n"),
        solution: { cmds: ["rm -rf junk", "rm temp.txt"] },
      },
      {
        id: "link", title: "A shortcut with ln -s",
        text: "Two versions of a report exist in <code>v1</code> and <code>v2</code>. Create a symbolic link named <code>latest</code> that points at <code>v2/report.txt</code>, so that <code>cat latest</code> shows the new text.",
        files: { "v1/report.txt": "old report\n", "v2/report.txt": "new report\n" },
        check: (sh, w) => w.sh("cat latest").out.trim() === "new report" && w.ran(/\bln\s+-s\b/),
        solution: { cmds: ["ln -s v2/report.txt latest"] },
      },
    ],
    notes: [
      H("Creating and opening files"),
      CODE(`
$ mkdir new                  make a directory
$ touch newfile.txt          make an empty file
$ xdg-open newfile.txt       open with the desktop default program
$ cat a.txt b.txt c.txt      print files one after another (concatenate)
`, "sh"),
      P("Remember that <code>cat</code> concatenates: with several names it joins them, with one name it prints it."),
      H("cp, mv and rm"),
      CODE(`
$ cp /usr/share/dict/words ~/                 copy a file to the home directory
$ cp /usr/share/dict/words ~/documents        copy a file into documents
$ cp <file1> <file2> ... <destination>        copy a group of files to a destination
$ cp -r <folder> <destination>                copy a folder and its contents
`, "sh"),
      CODE(`
$ mv DS1234.jpg photo.jpg      renames the file to photo.jpg
$ mv photo.jpg ~/pictures      moves the file into the pictures folder
`, "sh"),
      CODE(`
$ rm -rf ~/pictures            deletes the folder and all of its contents
`, "sh"),
      WARN("<code>rm -rf</code> asks no questions and cannot be undone. Read the path twice. <code>-r</code> means recursive (go into folders) and <code>-f</code> means force (no prompts, ignore missing files). Plain <code>rm</code> refuses to remove a folder, and <code>rmdir</code> removes only empty ones."),
      H("Reading files"),
      TABLE(["Command", "Use"], [
        ["<code>cat f</code>", "print the whole file"],
        ["<code>head -n 3 f</code>", "first three lines"],
        ["<code>tail -n 3 f</code>", "last three lines"],
        ["<code>wc -l f</code>", "count lines (<code>-w</code> words, <code>-c</code> bytes)"],
        ["<code>sort f</code>, <code>uniq</code>", "sort lines, collapse neighbouring duplicates"],
        ["<code>stat f</code>, <code>file f</code>", "details of a file, and a guess at its kind"],
        ["<code>find dir -name \"*.c\"</code>", "search a tree by name (<code>-type f</code> or <code>d</code>, <code>-maxdepth N</code>)"],
        ["<code>du -h</code>, <code>df</code>", "space used by files, free space on disks"],
      ]),
      H("Permissions and chmod"),
      P("<code>chmod</code> changes the permissions of a file: readable (<code>r</code>), writable (<code>w</code>) or executable (<code>x</code>). A file has three sets: owner (<code>u</code>), group (<code>g</code>) and others (<code>o</code>)."),
      CODE(`
-rwxr-xr-x     owner rwx, group r-x, others r-x
$ chmod u+x myscript.sh     symbolic: add execute for the owner
$ chmod go-w file           remove write from group and others
$ chmod 755 myscript.sh     octal: r=4 w=2 x=1, so 7=rwx, 5=r-x
$ chmod 600 secret.txt      owner read and write only
`, "sh"),
      H("Links"),
      P("<code>ln -s target linkname</code> makes a symbolic link: a small file that points to another path. Reading the link reads the target."),
      H("Wildcards and safety"),
      P("The shell expands <code>*</code> before <code>rm</code>, <code>mv</code> or <code>cp</code> sees it. <code>mv *.jpg photos</code> moves every jpg. Use <code>echo *.jpg</code> first to preview what a wildcard will match."),
      QUIZ("u3-q1", "photo.jpg and the folder pictures exist. What does mv photo.jpg pictures do?",
        ["Renames photo.jpg to pictures", "Moves photo.jpg into the folder pictures", "Copies photo.jpg into pictures and keeps the original", "Fails because pictures exists"], 1,
        "If the last argument is an existing directory, mv moves the file into it. If it is not a directory, mv renames."),
      QUIZ("u3-q2", "What do the permissions rwxr-x--- mean?",
        ["Everyone can run the file", "Owner can read, write and run it; the group can read and run it; others have no access", "Owner can only read it", "Only the group can write it"], 1,
        "Three triples: owner rwx, group r-x, others ---. In octal that is 750."),
    ],
  });

  /* ------------------------------------------------------------------ u4 */
  add({
    id: "u4", slug: "streams", title: "Streams, redirection and pipes", ref: "Tutorial 1, Lecture 1",
    brief: [
      P("By default a program reads from <b>standard input</b> (the keyboard) and writes to <b>standard output</b> (the screen). The shell can rewire these streams: <code>&gt;</code> sends output into a file, <code>&gt;&gt;</code> appends, <code>&lt;</code> feeds a file into input, and <code>|</code> connects one program's output to the next program's input."),
      DIAGRAM("streams-pipeline"),
      CODE(`
$ echo hello > hello.txt
$ cat < hello.txt > hello2.txt
$ grep "^a" /usr/share/dict/words | wc -l
`, "sh"),
      P("This is how scripts are tested: feed saved input, compare to saved expected output with <code>diff</code>, and read the exit status with <code>echo $?</code>."),
    ],
    missions: [
      {
        id: "redirect", title: "Write, append and copy with redirection",
        text: "Create <code>hello.txt</code> containing the line <code>hello</code>, then append a second line <code>world</code>. Finally copy it to <code>hello2.txt</code> using only <code>cat</code> with <code>&lt;</code> and <code>&gt;</code>.",
        check: (sh, w) => same(w.read("hello.txt"), "hello\nworld\n") && same(w.read("hello2.txt"), "hello\nworld\n") && w.ran(/cat\s*<\s*hello\.txt\s*>\s*hello2\.txt/),
        solution: { cmds: ["echo hello > hello.txt", "echo world >> hello.txt", "cat < hello.txt > hello2.txt"] },
      },
      {
        id: "grep", title: "Count with grep and wc",
        text: "Count the words in <code>/usr/share/dict/words</code> that start with <code>a</code> (<code>grep \"^a\"</code>) and save just the number into <code>count_a.txt</code>.",
        check: (sh, w) => { const n = (w.read("/usr/share/dict/words") || "").split("\n").filter(x => x.startsWith("a")).length; return n > 0 && num(w.read("count_a.txt")) === n && w.ran(/grep.*\|\s*wc/); },
        solution: { cmds: ["grep \"^a\" /usr/share/dict/words | wc -l > count_a.txt"] },
      },
      {
        id: "five", title: "Pattern with a regular expression",
        text: "How many words in the dictionary have exactly five letters? Use <code>grep -E</code> with an anchored pattern and <code>wc -l</code>, and save the number into <code>five.txt</code>.",
        hint: "<code>^</code> is the start of a line, <code>$</code> the end, and <code>.{5}</code> is exactly five characters.",
        check: (sh, w) => { const n = (w.read("/usr/share/dict/words") || "").split("\n").filter(x => x.length === 5).length; return n > 0 && num(w.read("five.txt")) === n && w.ran(/grep\s+-\w*E/); },
        solution: { cmds: ["grep -E \"^.{5}$\" /usr/share/dict/words | wc -l > five.txt"] },
      },
      {
        id: "uniq", title: "A pipeline of small tools",
        text: "<code>visits.txt</code> has one visitor name per line. Use <code>sort</code> and <code>uniq</code> in a pipe to save the list of distinct names into <code>names.txt</code>. Then use <code>grep -c</code> to save how many times <code>bob</code> visited into <code>bob.txt</code>.",
        files: { "visits.txt": "bob\nalice\nbob\ncarol\nalice\nbob\n" },
        hint: "<code>uniq</code> only merges neighbouring duplicates, so sort first. <code>grep -c</code> prints the number of matching lines.",
        check: (sh, w) => same(w.read("names.txt"), "alice\nbob\ncarol\n") && num(w.read("bob.txt")) === 3 && w.ran(/sort.*\|\s*uniq/),
        solution: { cmds: ["sort visits.txt | uniq > names.txt", "grep -c bob visits.txt > bob.txt"] },
      },
      {
        id: "pytest", title: "Test a Python script with redirection",
        text: "<code>myscript.py</code> reads a number and prints it. Make it executable, run it with <code>test1.in</code> as input and save the output to <code>actual_output.txt</code>. Create <code>test1.expected</code> with the output you expect (note the prompt has no newline), then run the one-step pipe test <code>./myscript.py &lt; test1.in | diff - test1.expected</code>. It must print nothing.",
        files: {
          "myscript.py": "#!/usr/bin/python3\nx = int(input(\"Enter a number : \"))\nprint(x)\n",
          "test1.in": "456\n",
        },
        hint: "<code>echo \"Enter a number : 456\" &gt; test1.expected</code>. Then <code>echo $?</code> should print 0.",
        check: (sh, w) => w.isExec("myscript.py") && same(w.read("actual_output.txt"), "Enter a number : 456\n") && same(w.read("test1.expected"), "Enter a number : 456\n") &&
          w.ran(/myscript\.py\s*<\s*test1\.in\s*\|\s*diff\s+-\s+test1\.expected/, h => h.status === 0 && h.out === ""),
        solution: { cmds: ["chmod u+x myscript.py", "./myscript.py < test1.in > actual_output.txt", "echo \"Enter a number : 456\" > test1.expected", "./myscript.py < test1.in | diff - test1.expected", "echo $?"] },
      },
      {
        id: "bashtest", title: "Fix a failing test",
        text: "<code>square.sh</code> should print the square of a number, but its tests fail. Run <code>./square.sh &lt; sq1.in | diff - sq1.expected</code>, read the difference, fix the script and make both tests (<code>sq1</code> and <code>sq2</code>) pass.",
        files: {
          "square.sh": { content: "#!/bin/bash\nprintf \"Enter a number : \"\nread n\necho $((n + n))\n", mode: 0o755 },
          "sq1.in": "7\n", "sq1.expected": "Enter a number : 49\n",
          "sq2.in": "12\n", "sq2.expected": "Enter a number : 144\n",
        },
        check: (sh, w) => ["sq1", "sq2"].every(t => { const r = w.sh(`./square.sh < ${t}.in | diff - ${t}.expected`); return r.status === 0 && r.out === ""; }),
        solution: { files: { "square.sh": { content: "#!/bin/bash\nprintf \"Enter a number : \"\nread n\necho $((n * n))\n", mode: 0o755 } }, cmds: ["./square.sh < sq1.in | diff - sq1.expected"] },
      },
    ],
    notes: [
      H("Stream redirection"),
      NOTE("\"By default the shell has two streams, input and output. You can rewire these streams into files or out of them, if you wish.\""),
      CODE(`
$ echo hello > hello.txt          output goes into the file (overwrites)
$ cat hello.txt
hello
$ cat < hello.txt                 the file is the input
hello
$ cat < hello.txt > hello2.txt    both at once
$ echo again >> hello.txt         append instead of overwrite
`, "sh"),
      P("<code>&gt;</code> and <code>&lt;</code> are called redirectors. Remember that <code>cat</code> concatenates: with no file names it simply copies its input to its output."),
      WARN("<code>&gt;</code> destroys the old contents of the target file before the command even runs. <code>sort f &gt; f</code> leaves you with an empty file."),
      H("printf"),
      CODE(`
$ printf "Hello there\\n"        outputs "Hello there"
$ printf "Hello, %s" Alice      outputs "Hello, Alice"
`, "sh"),
      P("<code>printf</code> works like the C function: no automatic newline, so add <code>\\n</code> yourself. <code>%s</code> prints a string and <code>%d</code> an integer."),
      H("grep"),
      P("<code>grep</code> is an advanced text viewer: it prints the lines that match a pattern."),
      CODE(`
$ grep "^a" /usr/share/dict/words              words that start with a
$ grep "^a" /usr/share/dict/words | wc -l      count them
`, "sh"),
      TABLE(["Flag", "Meaning"], [
        ["<code>-i</code>", "ignore case"],
        ["<code>-v</code>", "invert: print lines that do NOT match"],
        ["<code>-c</code>", "print only the number of matching lines"],
        ["<code>-n</code>", "prefix each line with its line number"],
        ["<code>-r</code>", "search all files below a directory"],
        ["<code>-E</code>", "extended regular expressions (<code>+</code>, <code>?</code>, <code>|</code>, <code>{n}</code>)"],
      ]),
      P("Pattern symbols: <code>^</code> start of line, <code>$</code> end of line, <code>.</code> any one character, <code>*</code> zero or more of the previous item. Put patterns in quotes so the shell leaves them alone."),
      H("Pipes"),
      P("A pipe <code>|</code> connects the output of the left program to the input of the right one, with no intermediate file. Each tool is small, and together they do real work."),
      CODE(`
$ ls /usr/bin | wc -l                 how many programs
$ sort visits.txt | uniq -c           count duplicates
$ cat file | sort | uniq | head -n 3  a longer chain
$ ls -l | tee list.txt | wc -l        tee also saves a copy
`, "sh"),
      DIAGRAM("streams-pipeline", "Redirection and pipes rewire the standard streams."),
      NOTE("Real shells have a third stream, standard error (stderr, written with <code>2&gt;</code>), and use <code>/dev/null</code> as a bin for unwanted output. The practice terminal mixes error messages into the screen and does not support <code>2&gt;</code>, but you will meet it on real machines."),
      H("Redirection with scripts and testing"),
      P("A script can be fed from a file just like <code>cat</code>. The notes' example is a Python program (the same idea works for a bash script):"),
      CODE(`
#!/usr/bin/python3
x = int(input("Enter a number : "))
print(x)
`, "py"),
      CODE(`
$ cat number.txt
45
$ ./myscript.py < number.txt                      redirect a file into the script's input
$ ./myscript.py < number.txt > actual_output.txt  and save its output into another file
`, "sh"),
      NOTE("<b>Correction:</b> the notes write the first line as <code>#! usr/bin/python3.11</code>. A shebang needs the absolute path with a leading slash and no space problems: <code>#!/usr/bin/python3</code>. Look in <code>/usr/bin</code> for the exact name on your machine (<code>python</code>, <code>python3</code>, <code>python3.11</code>, ...). The notes also call the Python file <code>myscript.sh</code>; use a <code>.py</code> name so it is not mistaken for a shell script."),
      H("Test cases with diff and exit status"),
      P("A test case is a pair of files: <code>test1.in</code> (the input) and <code>test1.expected</code> (the output we want)."),
      CODE(`
$ cat test1.in
456
$ echo "Enter a number : 456" > test1.expected
$ ./myscript.py < test1.in > actual_output.txt
$ diff test1.expected actual_output.txt
$ echo $?
0
`, "sh"),
      LIST([
        "No output from <code>diff</code> means the files are identical: the test passed.",
        "<code>echo $?</code> prints the exit status of the last command. 0 means success (here, no differences); non-zero means failure.",
      ]),
      P("The prompt text has no newline, so with redirected input the program prints <code>Enter a number : </code> immediately followed by <code>456</code>. That is why the expected file reads <code>Enter a number : 456</code>."),
      P("With a pipe the intermediate file disappears. The <code>-</code> tells <code>diff</code> to read standard input:"),
      CODE(`
$ ./myscript.py < test1.in | diff - test1.expected
$ echo $?
0
`, "sh"),
      P("The same pipe test works for a bash script such as <code>square.sh</code>, and later for compiled C programs: any program that reads stdin and writes stdout can be tested this way."),
      QUIZ("u4-q1", "What is in out.txt after: echo a > out.txt; echo b > out.txt; echo c >> out.txt ?",
        ["a b c on three lines", "b and c on two lines", "only c", "only b"], 1,
        "The second > overwrites the file, so a is lost. >> appends, so c is added after b."),
      QUIZ("u4-q2", "Which command counts the lines of notes.txt that contain the word todo?",
        ["wc -l todo notes.txt", "grep todo notes.txt | wc -l", "cat notes.txt > grep todo", "grep todo | wc notes.txt"], 1,
        "grep prints the matching lines and the pipe hands them to wc -l, which counts them. Redirection with > sends output to a file, not to a command."),
    ],
  });

  /* ------------------------------------------------------------------ u5 */
  add({
    id: "u5", slug: "scripts", title: "Shell scripts", ref: "Tutorial 1, Lecture 1",
    brief: [
      P("bash is a programming language, and anything you can type you can save in a file. The first line, the <b>shebang</b>, says which program should run the file: <code>#!/bin/bash</code> for bash or <code>#!/usr/bin/python3</code> for Python. Make the file executable with <code>chmod u+x</code>, then run it with <code>./name</code>."),
      CODE(`
#!/bin/bash
dir_name=$(basename "$1")
file_count=$(find "$1" -maxdepth 1 -type f | wc -l)
echo "$dir_name has $file_count files"
`, "sh"),
      P("<code>$1</code> is the first argument. <code>$( )</code> captures the output of a command into a variable. There is no space around <code>=</code> in an assignment. You also get <code>if</code>, <code>for</code> and <code>while</code>."),
    ],
    missions: [
      {
        id: "hello", title: "Your first script",
        text: "Create an executable script <code>hello.sh</code> (shebang line plus an <code>echo</code>) that prints <code>Hello, scripts!</code>.",
        check: (sh, w) => w.isExec("hello.sh") && /^#!\/bin\/(ba)?sh/.test(w.read("hello.sh") || "") && w.sh("./hello.sh").out.trim() === "Hello, scripts!",
        solution: { files: { "hello.sh": { content: "#!/bin/bash\necho \"Hello, scripts!\"\n", mode: 0o755 } } },
      },
      {
        id: "count", title: "Count the files",
        text: "Write <code>count_files.sh</code> from the notes: given a directory as <code>$1</code> it prints <code>NAME has N files</code>, counting only regular files directly inside it.",
        hint: "<code>find \"$1\" -maxdepth 1 -type f | wc -l</code> counts the files, <code>basename</code> gives the folder name.",
        check: (sh, w) => w.isExec("count_files.sh") &&
          w.sh("mkdir -p t/x && touch t/x/1 t/x/2 t/x/3 && mkdir t/x/sub && touch t/x/sub/9 && ./count_files.sh t/x").out.trim().replace(/\s+/g, " ") === "x has 3 files" &&
          w.sh("mkdir -p t/y && touch t/y/1 && ./count_files.sh t/y").out.trim().replace(/\s+/g, " ") === "y has 1 files",
        solution: { files: { "count_files.sh": { content: "#!/bin/bash\ndir_name=$(basename \"$1\")\nfile_count=$(find \"$1\" -maxdepth 1 -type f | wc -l)\necho \"$dir_name has $file_count files\"\n", mode: 0o755 } } },
      },
      {
        id: "greet", title: "Arguments and exit status",
        text: "Write <code>greet.sh</code>. With a name it prints <code>Hello, NAME!</code>. With no arguments it prints a line starting with <code>usage</code> and exits with status 1.",
        hint: "<code>$#</code> is the number of arguments, and <code>[ $# -eq 0 ]</code> tests it. <code>exit 1</code> ends the script with failure.",
        check: (sh, w) => { if (!w.isExec("greet.sh")) return false; const a = w.sh("./greet.sh Alice"), b = w.sh("./greet.sh"), c = w.sh("./greet.sh Bob"); return a.out.trim() === "Hello, Alice!" && c.out.trim() === "Hello, Bob!" && a.status === 0 && b.status === 1 && /^usage/.test((b.out + b.err).trim()); },
        solution: { files: { "greet.sh": { content: "#!/bin/bash\nif [ $# -eq 0 ]; then\n  echo \"usage: greet.sh NAME\"\n  exit 1\nfi\necho \"Hello, $1!\"\n", mode: 0o755 } } },
      },
      {
        id: "loops", title: "Fix the loops",
        text: "<code>loops.sh</code> should print 1 to 5, then 0 2 4 6 8 (one per line), but it has the errors found in the notes. Find them and fix them.",
        files: { "loops.sh": { content: "#!/bin/bash\nfor i in seq 1 5; do\n  echo \\$i\ndone\nfoo=0\nwhile [ \\$foo -lt 10 ]; do\n  echo \\$foo\n  let foo-foo+2\ndone\n", mode: 0o755 } },
        hint: "Three kinds of mistake: command substitution, a stray backslash, and the assignment inside <code>let</code>.",
        check: (sh, w) => w.sh("./loops.sh").out === "1\n2\n3\n4\n5\n0\n2\n4\n6\n8\n",
        solution: { files: { "loops.sh": { content: "#!/bin/bash\nfor i in $(seq 1 5); do\n  echo $i\ndone\nfoo=0\nwhile [ $foo -lt 10 ]; do\n  echo $foo\n  let foo=foo+2\ndone\n", mode: 0o755 } } },
      },
      {
        id: "python", title: "A Python script",
        text: "Write <code>double.py</code>: it reads an integer from standard input and prints twice its value. It needs a Python shebang and execute permission.",
        hint: "<code>x = int(input())</code> then <code>print(x * 2)</code>.",
        check: (sh, w) => w.isExec("double.py") && /^#!\/usr\/bin\/(env )?python/.test(w.read("double.py") || "") &&
          w.sh("echo 21 | ./double.py").out.trim() === "42" && w.sh("echo -5 | ./double.py").out.trim() === "-10",
        solution: { files: { "double.py": { content: "#!/usr/bin/python3\nx = int(input())\nprint(x * 2)\n", mode: 0o755 } } },
      },
      {
        id: "parity", title: "Decide with if",
        text: "Write <code>parity.sh N</code> that prints <code>even</code> or <code>odd</code> for the number <code>N</code>. Use arithmetic <code>$(( ))</code> and an <code>if</code> with <code>[ ]</code>.",
        hint: "<code>$((n % 2))</code> is the remainder. Compare with <code>-eq 0</code> (numbers use -eq, strings use =).",
        check: (sh, w) => w.isExec("parity.sh") && ["4:even", "7:odd", "0:even", "13:odd"].every(t => { const [n, r] = t.split(":"); return w.sh("./parity.sh " + n).out.trim() === r; }),
        solution: { files: { "parity.sh": { content: "#!/bin/bash\nn=$1\nif [ $((n % 2)) -eq 0 ]; then\n  echo even\nelse\n  echo odd\nfi\n", mode: 0o755 } } },
      },
    ],
    notes: [
      H("Shell programs: variables"),
      CODE(`
foo="bar"
echo foo          prints: foo
echo $foo         prints: bar
`, "sh"),
      P("Notice there are no spaces around <code>=</code> in <code>foo=\"bar\"</code>: with spaces the shell would try to run a command called <code>foo</code>. A <code>$</code> reads a variable. The form <code>$(command)</code> or grave quotes (backticks) run a command and use its output."),
      CODE(`
foo=$(ls)
echo $foo
bar=\`ls\`
echo $bar
`, "sh"),
      P("Grave quotes do the same thing as <code>$( )</code>, but <code>$( )</code> nests more clearly and is preferred. Special variables: <code>$1</code>, <code>$2</code> are the arguments, <code>$#</code> their number, <code>$@</code> all of them, <code>$0</code> the script name, <code>$?</code> the exit status of the last command."),
      CODE(`
let foo=foo+2           integer arithmetic on a variable
echo $((3 + 4 * 2))     arithmetic expansion prints 11
export NAME=value       pass a variable to programs you start
`, "sh"),
      H("Conditionals"),
      P("Conditionals are backed by <code>fi</code>: they start with <code>if ... then ... else ... fi</code>."),
      CODE(`
if [ "$foo" = "$bar" ];
then
  echo sesquipedalian
else
  echo loquacious
fi
`, "sh"),
      TABLE(["Test", "True when"], [
        ["<code>[ \"$a\" = \"$b\" ]</code>", "the strings are equal (<code>!=</code> for different)"],
        ["<code>[ $x -eq 5 ]</code>", "numbers: <code>-eq -ne -lt -le -gt -ge</code>"],
        ["<code>[ -f path ]</code>, <code>[ -d path ]</code>", "path is a regular file, a directory"],
        ["<code>[ -z \"$s\" ]</code>", "the string is empty"],
      ]),
      WARN("The spaces inside <code>[ ]</code> are required: <code>[ $x -lt 10 ]</code> works, <code>[$x -lt 10]</code> does not. <code>[</code> is really a command named <code>[</code>, and <code>]</code> is its last argument."),
      H("Loops"),
      P("Looping through the files of a directory:"),
      CODE(`
for file_var in \`ls\` ;
do
  echo file: $file_var
done
`, "sh"),
      P("Looping over a range (like Python's range):"),
      CODE(`
for i in $(seq 1 10);
do
  echo $i
done
`, "sh"),
      P("Looping while a condition is true:"),
      CODE(`
foo=0
while [ $foo -lt 10 ];
do
  echo $foo
  let foo=foo+2
done
`, "sh"),
      NOTE("<b>Correction:</b> the notes contain a few typos in these loops. <code>for i in seq 1 10</code> loops over the four words <code>seq 1 10</code>; it needs <code>$(seq 1 10)</code> to run the command. <code>let foo-foo+2</code> must be <code>let foo=foo+2</code>. <code>echo \\$i</code> and <code>[ \\$foo -lt 10 ]</code> have a backslash that stops the variable from being read: write <code>echo $i</code> and <code>[ $foo -lt 10 ]</code>."),
      H("A script that counts files"),
      P("A one-line way to count files is to list long, keep lines starting with <code>-</code> (regular files), and count them:"),
      CODE(`
$ ls -l | grep "^-" | wc -l
`, "sh"),
      P("As a script that takes the directory as an argument:"),
      CODE(`
#!/bin/bash
# Get the directory name
dir_name=$(basename "$1")

# Count files in the directory
file_count=$(find "$1" -maxdepth 1 -type f | wc -l)

# Output the result
echo "$dir_name has $file_count files"
`, "sh"),
      NOTE("<b>Correction:</b> the notes write the first line as <code>#! usr/bin/</code>. A shebang is <code>#!</code> followed by the absolute path of the interpreter, with a leading slash: <code>#!/bin/bash</code>."),
      H("Shell files and the shebang"),
      LIST([
        "In the first line you define the language the file is written in. For Python that is <code>#!/usr/bin/python3</code>; look in <code>/usr/bin</code> for the exact name (<code>python</code>, <code>python3</code>, <code>python3.11</code>).",
        "<code>ls -l</code> shows the permissions of a file: read, write and execute.",
        "<code>chmod u+x myscript.sh</code> makes the file an executable script. Then run it with <code>./myscript.sh</code>.",
        "<code>nano abs_lec.txt</code> and <code>vim my_script.sh</code> create a new file and open it in an editor (next lesson).",
      ]),
      CODE(`
#!/usr/bin/python3
x = int(input("Enter a number : "))
print(f"you typed {x}")
`, "py"),
      P("The same task in bash uses <code>read</code>:"),
      CODE(`
#!/bin/bash
printf "Enter a number : "
read x
echo $x
`, "sh"),
      P("Both work with <code>./myscript &lt; number.txt</code> and can be tested with <code>diff</code> exactly as in the previous lesson. A script's exit status is the status of its last command, or the number you give to <code>exit</code>."),
      QUIZ("u5-q1", "What does for i in seq 1 3; do echo $i; done print?",
        ["1 2 3 on separate lines", "The three words seq, 1 and 3 on separate lines", "Nothing", "An error"], 1,
        "Without $( ) there is no command substitution: the loop variable takes the three words seq, 1 and 3. Use for i in $(seq 1 3)."),
      QUIZ("u5-q2", "A script has no execute permission. Which fixes that?",
        ["chmod u+x script.sh", "chmod u-x script.sh", "cat script.sh", "mv script.sh script"], 0,
        "u+x adds execute for the owner. After that ./script.sh runs it using the interpreter named in the shebang line."),
    ],
  });

  /* ------------------------------------------------------------------ u6 */
  add({
    id: "u6", slug: "editors", title: "Editors: nano and vim", ref: "Tutorial 1, Lecture 1",
    brief: [
      P("Both editors open in an overlay on this site and behave like the real ones. <b>nano</b> is the gentle one: type to insert text, and the shortcut bar at the bottom lists the commands (<code>^</code> means Ctrl). <b>vim</b> is modal: it starts in normal mode where keys are commands, and you press <kbd>i</kbd> to insert text and <kbd>Esc</kbd> to come back."),
      CODE(`
$ nano abs_lec.txt        Ctrl+O then Enter saves, Ctrl+X exits
$ vim my_script.sh        i to type, Esc, then :wq saves and quits
`, "sh"),
      P("In vim, <code>:wq</code> saves and quits and <code>:q!</code> quits without saving. Missions here check the saved file, so remember to save."),
    ],
    missions: [
      {
        id: "nano-new", title: "nano: write a file",
        text: "Run <code>nano notes.txt</code>, type three lines (<code>Linux</code>, <code>bash</code>, <code>nano</code>), save with <kbd>Ctrl</kbd>+<kbd>O</kbd> and <kbd>Enter</kbd>, and exit with <kbd>Ctrl</kbd>+<kbd>X</kbd>.",
        hint: "nano shows <code>File Name to Write: notes.txt</code> after <kbd>Ctrl</kbd>+<kbd>O</kbd>: just press <kbd>Enter</kbd>.",
        check: (sh, w) => same(w.read("notes.txt"), "Linux\nbash\nnano\n"),
        solution: { files: { "notes.txt": "Linux\nbash\nnano\n" }, cmds: ["nano notes.txt"] },
      },
      {
        id: "nano-move", title: "nano: cut and paste lines",
        text: "<code>order.txt</code> lists three lines in the wrong order. Open it in nano and use <kbd>Ctrl</kbd>+<kbd>K</kbd> (cut line) and <kbd>Ctrl</kbd>+<kbd>U</kbd> (paste) so that it reads <code>first</code>, <code>second</code>, <code>third</code>.",
        files: { "order.txt": "third\nfirst\nsecond\n" },
        check: (sh, w) => same(w.read("order.txt"), "first\nsecond\nthird\n"),
        solution: { files: { "order.txt": "first\nsecond\nthird\n" }, cmds: ["nano order.txt"] },
      },
      {
        id: "vim-script", title: "vim: a script from scratch",
        text: "Use <code>vim hello_vim.sh</code> to write a script with a shebang that prints <code>Hello from vim</code>. Save and quit, then make it executable and run it.",
        hint: "<kbd>i</kbd>, type, <kbd>Esc</kbd>, <code>:wq</code> and <kbd>Enter</kbd>. Afterwards <code>chmod u+x hello_vim.sh</code>.",
        check: (sh, w) => w.isExec("hello_vim.sh") && /^#!\/bin\/bash/.test(w.read("hello_vim.sh") || "") && w.sh("./hello_vim.sh").out.trim() === "Hello from vim",
        solution: { files: { "hello_vim.sh": { content: "#!/bin/bash\necho \"Hello from vim\"\n", mode: 0o755 } }, cmds: ["vim hello_vim.sh", "chmod u+x hello_vim.sh", "./hello_vim.sh"] },
      },
      {
        id: "vim-typo", title: "vim: fix every typo",
        text: "<code>story.txt</code> contains the typo <code>teh</code> several times. Fix all of them in one go with a vim substitution command.",
        files: { "story.txt": "teh cat sat on teh mat\nteh end\n" },
        hint: "From normal mode: <code>:%s/teh/the/g</code> then <kbd>Enter</kbd>, then <code>:wq</code>.",
        check: (sh, w) => same(w.read("story.txt"), "the cat sat on the mat\nthe end\n"),
        solution: { files: { "story.txt": "the cat sat on the mat\nthe end\n" }, cmds: ["vim story.txt"] },
      },
      {
        id: "vim-challenge", title: "vim: editing challenge",
        text: "Open <code>challenge.txt</code> in vim. Delete the line <code>DELETE ME</code>, duplicate the line <code>line three</code> (so it appears twice), and add a final line <code>line five</code>. Save.",
        files: { "challenge.txt": "line one\nDELETE ME\nline three\nline four\n" },
        hint: "<code>dd</code> deletes a line, <code>yyp</code> copies the current line and pastes it below, <kbd>G</kbd> jumps to the last line and <kbd>o</kbd> opens a new line below it. <kbd>u</kbd> undoes.",
        check: (sh, w) => same(w.read("challenge.txt"), "line one\nline three\nline three\nline four\nline five\n"),
        solution: { files: { "challenge.txt": "line one\nline three\nline three\nline four\nline five\n" }, cmds: ["vim challenge.txt"] },
      },
    ],
    notes: [
      H("Why editors"),
      P("In a terminal you cannot click into a file, so you use a terminal editor. Two are common: <b>nano</b> (simple, shows its own help) and <b>vim</b> (very fast once learnt, available almost everywhere)."),
      H("nano"),
      P("nano is a text and code editor. To make a new file and step into it:"),
      CODE(`
$ nano abs_lec.txt
`, "sh"),
      P("What you see: a title bar at the top (<code>GNU nano</code> and the file name, or <code>New Buffer</code>), the text area in the middle, and two rows of shortcuts at the bottom such as <code>^G Help</code>, <code>^O Write Out</code>, <code>^W Where Is</code>, <code>^K Cut</code>, <code>^X Exit</code>. The caret <code>^</code> means the Ctrl key. You are always in insert mode: whatever you type goes into the file."),
      TABLE(["Keys", "Action"], [
        ["<kbd>Ctrl</kbd>+<kbd>O</kbd>", "write out (save): confirm the file name with <kbd>Enter</kbd>"],
        ["<kbd>Ctrl</kbd>+<kbd>X</kbd>", "exit. If there are unsaved changes nano asks <code>Save modified buffer?</code>: <kbd>Y</kbd> to save (then <kbd>Enter</kbd> for the name), <kbd>N</kbd> to discard"],
        ["<kbd>Ctrl</kbd>+<kbd>K</kbd>", "cut the current line"],
        ["<kbd>Ctrl</kbd>+<kbd>U</kbd>", "paste (uncut) the last cut line"],
        ["<kbd>Ctrl</kbd>+<kbd>W</kbd>", "search for text; <kbd>Enter</kbd> jumps to the match"],
        ["<kbd>Ctrl</kbd>+<kbd>G</kbd>", "help"],
        ["<kbd>Ctrl</kbd>+<kbd>A</kbd> / <kbd>Ctrl</kbd>+<kbd>E</kbd>", "start / end of the line"],
        ["arrow keys", "move the cursor"],
      ]),
      H("vim"),
      P("vim is also a text and code editor. Open or create a file with <code>vim my_script.sh</code>."),
      P("What you see: a new file is a column of <code>~</code> marks (empty lines) with a status line such as <code>\"my_script.sh\" [New]</code> at the bottom. There is no menu. In normal mode the bottom-left is empty. In insert mode it shows <code>-- INSERT --</code>. When you type <code>:</code> the cursor jumps to the bottom line to take a command."),
      TABLE(["Mode", "How to enter", "What keys do"], [
        ["normal", "start here, or press <kbd>Esc</kbd>", "keys are commands (move, delete, copy, paste)"],
        ["insert", "<kbd>i</kbd> (before cursor), <kbd>a</kbd> (after), <kbd>o</kbd> (new line below)", "keys type text"],
        ["command line", "<kbd>:</kbd> from normal mode", "type a command and press <kbd>Enter</kbd>"],
      ]),
      H("vim keystroke cheat table"),
      TABLE(["Keys", "Action"], [
        ["<code>i</code>, <code>a</code>, <code>o</code>, <code>O</code>", "insert before cursor, after cursor, on a new line below, on a new line above"],
        ["<kbd>Esc</kbd>", "back to normal mode"],
        ["<code>:wq</code>", "write (save) and quit"],
        ["<code>:w</code>", "save and stay"],
        ["<code>:q</code>", "quit (refused if unsaved changes)"],
        ["<code>:q!</code>", "quit without saving"],
        ["<code>h j k l</code> or arrows", "left, down, up, right"],
        ["<code>0</code>, <code>$</code>, <code>gg</code>, <code>G</code>", "start of line, end of line, first line, last line"],
        ["<code>x</code>", "delete the character under the cursor"],
        ["<code>dd</code>", "delete (cut) the current line"],
        ["<code>yy</code>", "copy (yank) the current line"],
        ["<code>p</code>, <code>P</code>", "paste below / above"],
        ["<code>u</code>, <kbd>Ctrl</kbd>+<kbd>R</kbd>", "undo, redo"],
        ["<code>/word</code> <kbd>Enter</kbd>", "search forward; <code>n</code> next match, <code>N</code> previous"],
        ["<code>:%s/old/new/g</code>", "replace every <code>old</code> with <code>new</code> in the whole file"],
        ["<code>:set number</code>", "show line numbers"],
      ]),
      P("A count multiplies a command: <code>3dd</code> deletes three lines, <code>yy</code> then <code>3p</code> pastes three copies."),
      WARN("If keys do strange things in vim, you are probably in the wrong mode. Press <kbd>Esc</kbd> once or twice and try again. To get out without saving anything, type <code>:q!</code>."),
      H("Making a script with an editor"),
      CODE(`
$ vim my_script.sh
(i, type the lines, Esc, :wq)
$ chmod u+x my_script.sh
$ ./my_script.sh
`, "sh"),
      QUIZ("u6-q1", "You are in vim and typed some text by mistake in normal mode. What gets you out without saving?",
        [":wq", ":q!", "Ctrl+X", "Esc alone"], 1,
        ":q! quits and throws the changes away. :wq saves, Ctrl+X is nano, and Esc only returns to normal mode."),
      QUIZ("u6-q2", "In nano, which pair moves a line elsewhere?",
        ["Ctrl+O then Ctrl+X", "Ctrl+K then Ctrl+U", "Ctrl+W then Ctrl+G", "dd then p"], 1,
        "Ctrl+K cuts the current line and Ctrl+U pastes it at the cursor. dd and p are the vim equivalents."),
    ],
  });

  /* ------------------------------------------------------------------ u7 */
  const GITID = "git config user.name \"Student\" && git config user.email \"student@example.com\"";
  add({
    id: "u7", slug: "git", title: "Git basics", ref: "Tutorial 1",
    brief: [
      P("Git is <b>version control</b>: it records snapshots of your project so you can see what changed, go back, and share work. Git does not automatically track the files in its folder. Changes go through a <b>stage</b>: you add files to it, then commit the staged snapshot."),
      CODE(`
$ git init
$ git add .
$ git commit -m "some commit message"
$ git status
$ git push
`, "sh"),
      P("Each commit needs your name and email once (<code>git config</code>). Use <code>git status</code> constantly: it tells you what is changed, staged or untracked. <code>git log --oneline</code> lists the history."),
    ],
    missions: [
      {
        id: "init", title: "Start a repository",
        text: "The folder <code>demo</code> holds a small project. Turn it into a git repository with <code>git init</code>, then look at <code>git status</code>.",
        files: { "demo/README.md": "# Demo\nA small project.\n", "demo/hello.c": "#include <stdio.h>\n\nint main(void) {\n    printf(\"hi\\n\");\n    return 0;\n}\n" },
        check: (sh, w) => w.sh("cd demo && git status").status === 0 && w.ran(/git\s+status/),
        solution: { cmds: ["cd demo", "git init", "git status"] },
      },
      {
        id: "commit", title: "Identity and first commit",
        text: "In <code>demo</code>, set your name and email with <code>git config</code>, stage everything and commit with the message <code>Initial commit</code>. Check the history with <code>git log --oneline</code>.",
        files: { "demo/README.md": "# Demo\nA small project.\n", "demo/hello.c": "#include <stdio.h>\n\nint main(void) {\n    printf(\"hi\\n\");\n    return 0;\n}\n" },
        check: (sh, w) => { const log = w.sh("cd demo && git log --oneline"); return log.status === 0 && lines(log.out).length === 1 && /Initial commit/.test(log.out) && w.sh("cd demo && git config user.name").out.trim().length > 0 && /@/.test(w.sh("cd demo && git config user.email").out); },
        solution: { cmds: ["cd demo", "git init", GITID, "git add .", "git commit -m \"Initial commit\"", "git log --oneline"] },
      },
      {
        id: "ignore", title: "Ignore build products",
        text: "<code>demo</code> contains a compiled <code>a.out</code> and <code>build.log</code> that should never be committed. Create a <code>.gitignore</code> that excludes them, commit the project, and make sure <code>git status --short</code> is empty afterwards.",
        files: { "demo/README.md": "# Demo\n", "demo/main.c": "int main(void) { return 0; }\n", "demo/a.out": "BINARY", "demo/build.log": "log\n" },
        hint: "Put one pattern per line in <code>.gitignore</code>, such as <code>*.log</code> and <code>a.out</code>. Commit <code>.gitignore</code> too.",
        check: (sh, w) => { const gi = w.read("demo/.gitignore") || ""; return /\.log/.test(gi) && /a\.out/.test(gi) && w.sh("cd demo && git status --short").out.trim() === "" && w.sh("cd demo && git log --oneline").out.trim().length > 0 && w.sh("cd demo && git show --stat").out.indexOf("a.out") < 0; },
        solution: { cmds: ["cd demo", "git init", GITID, "echo '*.log' > .gitignore", "echo a.out >> .gitignore", "git add .", "git commit -m \"Add project\"", "git status --short"] },
      },
      {
        id: "branch", title: "Branch and merge",
        text: "In <code>demo</code> make a repository with one commit, create a branch <code>feature</code>, add a file <code>feature.txt</code> on it and commit with a message that contains <code>Add feature</code>. Switch back to the main branch and merge <code>feature</code>, so that <code>feature.txt</code> exists there.",
        files: { "demo/README.md": "# Demo\n" },
        hint: "<code>git switch -c feature</code> (or <code>git checkout -b feature</code>) creates and enters a branch. <code>git switch main</code> goes back. <code>git merge feature</code> brings the work in.",
        check: (sh, w) => { const b = w.sh("cd demo && git branch").out; const log = w.sh("cd demo && git log --oneline").out; return /feature/.test(b) && /^\*\s+(?!feature)/m.test(b) && /Add feature/.test(log) && lines(log).length >= 2 && w.exists("demo/feature.txt"); },
        solution: { cmds: ["cd demo", "git init", GITID, "git add .", "git commit -m \"Initial commit\"", "git switch -c feature", "echo new > feature.txt", "git add feature.txt", "git commit -m \"Add feature\"", "git switch main", "git merge feature"] },
      },
      {
        id: "remote", title: "Connect a remote and push",
        text: "In <code>demo</code>, create a commit, add a remote called <code>origin</code> with the URL <code>https://example.com/team/demo.git</code>, and push with <code>git push</code>. The URL is fake: the simulator accepts the push.",
        files: { "demo/README.md": "# Demo\n" },
        hint: "<code>git remote add origin URL</code>, check with <code>git remote -v</code>, then <code>git push -u origin main</code>.",
        check: (sh, w) => /example\.com\/team\/demo\.git/.test(w.sh("cd demo && git remote -v").out) && w.ran(/git\s+push/, h => h.status === 0) && /\S/.test(w.sh("cd demo && git log --oneline").out),
        solution: { cmds: ["cd demo", "git init", GITID, "git add .", "git commit -m \"Initial commit\"", "git remote add origin https://example.com/team/demo.git", "git push -u origin main"] },
      },
    ],
    notes: [
      H("Version control"),
      P("Git is a version control system. It remembers every committed snapshot of your files, who made it and why."),
      LIST([
        "Git does not automatically track the files in its environment: new files are untracked until you add them.",
        "Git has a <b>stage</b> (also called the index). Files have to be staged before they are committed.",
      ]),
      H("The important commands"),
      CODE(`
git add .                        stage files (here: everything below the current folder)
git commit -m "some message"     record the staged files as a commit
git push                         send your commits to the remote repository
git status                       what is changed, staged, untracked
`, "sh"),
      H("What a first year needs for labs"),
      TABLE(["Command", "Use"], [
        ["<code>git init</code>", "turn the current folder into a repository (creates <code>.git</code>)"],
        ["<code>git config user.name \"Your Name\"</code>", "who you are. Add <code>--global</code> to set it for every repository"],
        ["<code>git config user.email you@uni.edu</code>", "your email for commits"],
        ["<code>git add file</code> or <code>git add .</code>", "stage a file, or everything"],
        ["<code>git commit -m \"message\"</code>", "create a commit from the staged changes"],
        ["<code>git log --oneline</code>", "one line per commit, newest first"],
        ["<code>git diff</code>", "unstaged changes (<code>git diff --staged</code> for staged)"],
        ["<code>git show</code>", "the latest commit with its changes"],
        ["<code>git status --short</code>", "compact status. Empty means a clean working directory"],
        ["<code>git restore file</code>", "throw away unstaged edits to a file"],
        ["<code>git restore --staged file</code>", "unstage a file but keep the edits"],
        ["<code>git rm file</code>, <code>git mv a b</code>", "delete or rename a tracked file and stage it"],
        ["<code>git branch</code>", "list branches (the current one has a star)"],
        ["<code>git switch -c name</code>", "create and enter a branch (<code>git checkout -b name</code> also works)"],
        ["<code>git switch name</code>", "move to an existing branch (<code>git checkout name</code>)"],
        ["<code>git merge name</code>", "merge that branch into the current one"],
        ["<code>git remote add origin URL</code>", "name a remote repository <code>origin</code>"],
        ["<code>git remote -v</code>", "show the remotes"],
        ["<code>git push -u origin main</code>", "first push: upload and remember the upstream; later just <code>git push</code>"],
        ["<code>git pull</code>", "fetch the remote's new commits and merge them"],
        ["<code>git clone URL</code>", "copy a remote repository to your machine. Used once at the start, for example <code>git clone https://example.com/team/demo.git</code>"],
      ]),
      H("Daily workflow"),
      CODE(`
$ git status
$ git add main.c
$ git commit -m "Fix off by one error"
$ git push
`, "sh"),
      P("Write commit messages that say what changed and why, in the present tense. Commit often and in small steps: it is far easier to find a bug between two small commits than between two large ones."),
      H(".gitignore"),
      P("A file called <code>.gitignore</code> lists patterns of files git should leave alone: compiled programs, object files and logs. One pattern per line."),
      CODE(`
a.out
*.o
*.log
`, "text"),
      WARN("Never commit compiled binaries or passwords. If a file was already committed, ignoring it later does not remove it from history."),
      H("Merging"),
      P("A branch is a movable pointer to a line of commits. Work on a branch, then merge it back. If both branches changed the same lines, git reports a <b>conflict</b> and marks the file with <code>&lt;&lt;&lt;&lt;&lt;&lt;&lt;</code>, <code>=======</code> and <code>&gt;&gt;&gt;&gt;&gt;&gt;&gt;</code>. Edit the file to the version you want, remove the markers, then <code>git add</code> and <code>git commit</code>."),
      QUIZ("u7-q1", "You edited main.c and ran git commit -m \"x\" without git add. What is committed?",
        ["The edit to main.c", "Nothing from main.c: the change was never staged", "Everything in the folder", "git refuses to run at all, with no message"], 1,
        "Only staged changes go into a commit. Run git add main.c first (git status shows the file under changes not staged for commit)."),
      QUIZ("u7-q2", "What does git push do?",
        ["Saves a snapshot on your machine", "Sends your commits to the remote repository", "Downloads others' commits", "Stages all files"], 1,
        "commit records locally, push uploads, pull downloads."),
    ],
  });

  /* ------------------------------------------------------------------ x0 */
  add({
    id: "x0", slug: "sandbox", title: "Sandbox", ref: "Free play",
    brief: [
      P("This is your free-play workspace. Your home directory is <b>persistent</b>: everything you create survives page reloads. The terminal has the editors <code>nano</code> and <code>vim</code>, the compiler <code>gcc</code> with <code>make</code>, the debugger <code>gdb</code>, and <code>git</code>."),
      P("There are no instructions here beyond the cheat sheet below. Three open challenges follow: each one is checked by what you build, not by the commands you type. Invent your own projects too."),
      CODE(`
$ mkdir -p ~/work/sandbox/play && cd ~/work/sandbox/play
$ nano hello.c
$ gcc -Wall -g -o hello hello.c && ./hello
`, "sh"),
    ],
    missions: [
      {
        id: "project", title: "Challenge: a small project",
        text: "In <code>proj</code>, build a C project with folders <code>src</code> and <code>include</code>, a <code>src/main.c</code>, a <code>Makefile</code> with targets <code>all</code> and <code>clean</code> that builds a program called <code>app</code>, a <code>.gitignore</code> listing <code>app</code>, and a git repository with at least one commit. Running <code>make</code> then <code>./app</code> must succeed.",
        hint: "Order: directories, main.c, Makefile (tabs before recipe lines), <code>make</code>, <code>.gitignore</code>, then <code>git init</code>, <code>git add .</code>, <code>git commit</code>.",
        check: (sh, w) => w.isDir("proj/src") && w.isDir("proj/include") && w.exists("proj/src/main.c") && /^clean:/m.test(w.read("proj/Makefile") || "") && /^all:/m.test(w.read("proj/Makefile") || "") &&
          /app/.test(w.read("proj/.gitignore") || "") && w.sh("cd proj && make && ./app").status === 0 && /\S/.test(w.sh("cd proj && git log --oneline").out) && w.sh("cd proj && git status --short").out.indexOf("app") < 0,
        solution: {
          files: {
            "proj/src/main.c": "#include <stdio.h>\n\nint main(void) {\n    printf(\"hello project\\n\");\n    return 0;\n}\n",
            "proj/include/.keep": "",
            "proj/Makefile": "all: app\n\napp: src/main.c\n\tgcc -Wall -o app src/main.c\n\nclean:\n\trm -f app\n",
            "proj/.gitignore": "app\n",
          },
          cmds: ["cd proj", "make", "git init", GITID, "git add .", "git commit -m \"Initial project\""],
        },
      },
      {
        id: "countc", title: "Challenge: count lines of C",
        text: "Write an executable script <code>count_c.sh</code> that takes a directory and prints the total number of lines in all <code>.c</code> files below it (any depth). Other file types must not be counted.",
        hint: "<code>find DIR -name \"*.c\"</code> lists the files, <code>cat</code> joins them, <code>wc -l</code> counts.",
        check: (sh, w) => w.isExec("count_c.sh") &&
          num(w.sh("mkdir -p t/sub && printf 'a\\nb\\n' > t/x.c && printf 'c\\n' > t/sub/y.c && printf 'z\\nz\\nz\\n' > t/z.txt && ./count_c.sh t").out) === 3 &&
          num(w.sh("mkdir -p u/a/b && printf '1\\n2\\n3\\n4\\n' > u/a/b/q.c && ./count_c.sh u").out) === 4,
        solution: { files: { "count_c.sh": { content: "#!/bin/bash\ncat $(find \"$1\" -name \"*.c\") | wc -l\n", mode: 0o755 } } },
      },
      {
        id: "todo", title: "Challenge: a to-do tool",
        text: "Write <code>todo.sh</code> with three commands. <code>./todo.sh add WORD</code> appends WORD to a file <code>todo.txt</code> in the current directory. <code>./todo.sh list</code> prints the items with line numbers. <code>./todo.sh count</code> prints how many items there are.",
        hint: "<code>echo $2 &gt;&gt; todo.txt</code> to add, <code>nl todo.txt</code> to number the lines, <code>wc -l &lt; todo.txt</code> to count. Decide with <code>if [ \"$1\" = \"add\" ]</code>.",
        check: (sh, w) => { if (!w.isExec("todo.sh")) return false; const r = w.sh("./todo.sh add milk && ./todo.sh add eggs && ./todo.sh add bread && ./todo.sh list && ./todo.sh count").out; const t = lines(r); return /1\s+milk/.test(t[0] || "") && /2\s+eggs/.test(t[1] || "") && /3\s+bread/.test(t[2] || "") && t[3] === "3"; },
        solution: { files: { "todo.sh": { content: "#!/bin/bash\nif [ \"$1\" = \"add\" ]; then\n  echo $2 >> todo.txt\nfi\nif [ \"$1\" = \"list\" ]; then\n  nl todo.txt\nfi\nif [ \"$1\" = \"count\" ]; then\n  wc -l < todo.txt\nfi\n", mode: 0o755 } } },
      },
    ],
    notes: [
      H("The workspace"),
      LIST([
        "Your home directory (<code>/home/user</code>, shown as <code>~</code>) is persistent across reloads. Mission files live in <code>~/work/&lt;lesson&gt;/</code>.",
        "Editors: <code>nano</code> and <code>vim</code> open in an overlay.",
        "Building: <code>gcc</code>, <code>make</code>, debugging with <code>gdb</code> and <code>valgrind</code>.",
        "Version control: <code>git</code>.",
        "There is no root: <code>sudo</code> refuses, and there is no real network or GUI (<code>xdg-open</code> does nothing).",
      ]),
      H("Cheat sheet: navigation"),
      TABLE(["Command", "Meaning"], [
        ["<code>pwd</code>", "print working directory"],
        ["<code>cd dir</code>, <code>cd ..</code>, <code>cd ~</code>", "go into dir, up one level, home"],
        ["<code>ls -lah</code>", "long listing with hidden files and readable sizes"],
        ["<code>tree</code>", "draw the directory tree"],
        ["<code>find . -name \"*.c\"</code>", "search by name"],
        ["<code>which cmd</code>, <code>man cmd</code>", "where a command is, its manual"],
      ]),
      H("Cheat sheet: files"),
      TABLE(["Command", "Meaning"], [
        ["<code>mkdir -p a/b</code>, <code>touch f</code>", "make directories, make an empty file"],
        ["<code>cp -r src dst</code>, <code>mv a b</code>", "copy (folders with -r), move or rename"],
        ["<code>rm f</code>, <code>rm -rf dir</code>, <code>rmdir dir</code>", "delete (careful), delete a tree, delete an empty folder"],
        ["<code>chmod u+x f</code>, <code>chmod 644 f</code>", "permissions"],
        ["<code>ln -s target link</code>, <code>stat f</code>, <code>file f</code>", "symlink, details, kind"],
        ["<code>du -h</code>, <code>df</code>", "disk usage"],
      ]),
      H("Cheat sheet: text"),
      TABLE(["Command", "Meaning"], [
        ["<code>cat</code>, <code>head -n N</code>, <code>tail -n N</code>, <code>tac</code>, <code>nl</code>", "show files, first, last, reversed, numbered"],
        ["<code>wc -l</code>, <code>sort</code>, <code>uniq -c</code>", "count lines, sort, count duplicates"],
        ["<code>grep -inrvcE pat files</code>", "search (ignore case, line numbers, recursive, invert, count, extended)"],
        ["<code>cut -d, -f2</code>, <code>tr a-z A-Z</code>, <code>awk '{print $1}'</code>, <code>sed 's/a/b/'</code>", "pick columns, translate, field printer, substitute"],
        ["<code>diff a b</code>, <code>cmp a b</code>", "compare files"],
      ]),
      H("Cheat sheet: redirection and pipes"),
      TABLE(["Syntax", "Meaning"], [
        ["<code>cmd &gt; f</code>, <code>cmd &gt;&gt; f</code>", "output to file (overwrite, append)"],
        ["<code>cmd &lt; f</code>", "file as input"],
        ["<code>a | b</code>", "output of a is input of b"],
        ["<code>cmd | tee f</code>", "print and save a copy"],
        ["<code>$(cmd)</code>", "use a command's output inside another command"],
        ["<code>cmd1 && cmd2</code>, <code>cmd1 || cmd2</code>, <code>cmd1 ; cmd2</code>", "run cmd2 if cmd1 succeeded, failed, or always"],
        ["<code>echo $?</code>", "exit status of the last command (0 is success)"],
        ["<code>xargs</code>", "turn input lines into arguments, for example <code>find . -name \"*.o\" | xargs rm</code>"],
      ]),
      H("Cheat sheet: scripting"),
      TABLE(["Syntax", "Meaning"], [
        ["<code>#!/bin/bash</code> then <code>chmod u+x f</code>", "shebang, make executable, run with <code>./f</code>"],
        ["<code>x=5</code>, <code>$x</code>, <code>$((x + 1))</code>, <code>let x=x+1</code>", "variables and arithmetic"],
        ["<code>$1 $2 $# $@ $0 $?</code>", "arguments, count, all arguments, script name, last status"],
        ["<code>if [ ... ]; then ... else ... fi</code>", "conditional"],
        ["<code>for i in $(seq 1 5); do ... done</code>", "loop over a list"],
        ["<code>while [ $x -lt 10 ]; do ... done</code>", "loop while true"],
        ["<code>read x</code>, <code>exit N</code>", "read a line from stdin, leave with a status"],
      ]),
      H("Cheat sheet: editing"),
      TABLE(["Editor", "Keys"], [
        ["nano", "<kbd>Ctrl</kbd>+<kbd>O</kbd> save, <kbd>Ctrl</kbd>+<kbd>X</kbd> exit, <kbd>Ctrl</kbd>+<kbd>K</kbd> cut line, <kbd>Ctrl</kbd>+<kbd>U</kbd> paste, <kbd>Ctrl</kbd>+<kbd>W</kbd> search"],
        ["vim", "<kbd>i</kbd> insert, <kbd>Esc</kbd> normal, <code>:wq</code> save and quit, <code>:q!</code> quit without saving, <code>dd</code> <code>yy</code> <code>p</code> <code>u</code>, <code>/text</code> search, <code>:%s/a/b/g</code> replace"],
      ]),
      H("Cheat sheet: git"),
      TABLE(["Command", "Meaning"], [
        ["<code>git init</code>, <code>git config user.name \"N\"</code>", "start a repository, set identity"],
        ["<code>git status</code>, <code>git diff</code>, <code>git log --oneline</code>", "inspect"],
        ["<code>git add .</code>, <code>git commit -m \"msg\"</code>", "stage and commit"],
        ["<code>git branch</code>, <code>git switch -c b</code>, <code>git merge b</code>", "branches"],
        ["<code>git remote add origin URL</code>, <code>git push</code>", "remote work"],
      ]),
      H("Cheat sheet: building C"),
      TABLE(["Command", "Meaning"], [
        ["<code>gcc -Wall -Wextra -g -o prog prog.c</code>", "compile with warnings and debug info"],
        ["<code>gcc -c f.c</code>, <code>gcc -o prog a.o b.o</code>", "compile to object, link objects"],
        ["<code>gcc -std=c11 -lm</code>, <code>-lpthread</code>, <code>-DNAME</code>, <code>-Iinclude</code>", "standard, libraries, macro, include path"],
        ["<code>make</code>, <code>make clean</code>", "build with a Makefile, tidy up"],
        ["<code>gdb ./prog</code>, <code>valgrind ./prog</code>", "debug, check memory"],
      ]),
      P("Ideas to practise: write a script that backs up a folder into a dated directory, a one-liner that lists the five most common words in a file, a Makefile for the C programs in <code>~/c</code>, or a git history of a small program with three branches."),
    ],
  });
})(typeof window !== "undefined" ? window : globalThis);
