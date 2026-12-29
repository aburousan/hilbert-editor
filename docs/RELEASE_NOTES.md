# Release notes

Paste the current section into the GitHub release when you cut a tag.

---

## 0.2.15

Typewriter mode keeps the line you are writing in the middle of the editor. Right-to-left writing is much better: spell check now works for Hebrew, Arabic, Persian and other non-Latin languages, the PDF preview can be searched, Find can ignore vowel marks, and line direction flips are remembered.

### Typewriter mode (issue #58)

Turn on View → Typewriter Mode, or the checkbox in App Settings, and the line you are writing stays in the middle of the editor while the text scrolls past it. The first and last lines can reach the middle too. A click does not scroll, so the text never jumps away from under the pointer; the next key you press brings that line to the middle. The view also stays put when the text changes under you, from a collaborator or from another program saving the file.

### Spell check for non-Latin languages

Spell check never ran on Hebrew, Arabic, Persian, Greek, Russian, Hindi or any other language not written in Latin letters, even with the right dictionary installed. The checker split those words into single letters and skipped them. Words are now put back together before they are checked, vowel marks and joiners included. Hebrew words typed with ' or ", such as ג'ירפה or צה"ל, count as one word, and the proper geresh and gershayim (צה״ל) are accepted too.

There are two new dictionaries in Settings → Spelling: Urdu and Yiddish. Each is saved with a note of where it came from and its licence. No free dictionary could be found for Pashto, Sindhi, Uyghur or Dhivehi.

### Search in the PDF

The magnifier in the preview's toolbar searches the PDF, as does Ctrl+F (⌘F on a Mac) while the preview has focus. Enter and Shift+Enter step through the matches, and Esc closes the search. Case, accents and vowel marks are ignored, so שלום finds שָׁלוֹם and cafe finds café. The search runs again by itself after each compile.

### Right-to-left editing

- Edit → Find Ignoring Vowel Marks finds a word with or without its marks: كتب finds كَتَبَ, and an alef finds the forms with hamza or madda.
- A line flipped with Flip This Line keeps its direction after switching tabs, closing the project or restarting Hilbert, and moves with its line when lines are added above it in another program.
- On a right-to-left line, Alt+← and Alt+→ (⌥ on a Mac) move by word in the direction the text runs, and on a Mac ⌘← and ⌘→ go to the visual start and end of the line.
- New Arabic and Hebrew templates, which pick a font you have installed.
- Document Settings offers fallback fonts for Arabic, Hebrew and other scripts.
- File, tab and suggestion names in a right-to-left language no longer scramble the text around them.
- The font list in Document Settings was empty when the Typst command-line tool was not installed. It now comes from Hilbert's own Typst.

### Under the hood

The code editor (Monaco) is updated to 0.58, along with other components. Right-to-left text in the editor still lays out correctly with the new version.

Auto-update picks this release up. Grammar and spelling checks remain basic.

---

## 0.2.14

Grammarly and other writing tools can now check your text, through a new Plain Text View. Tabs can be pinned and closed with a middle click, folded sections stay folded, and notes such as // TODO: are coloured and collected in one list. There are also snippets for common Typst blocks and maths, as in VS Code, and you can add your own.

### Grammarly and other writing tools (issue #57)

Grammarly could not read Hilbert's editor. Turn on View → Plain Text View and the file opens as a plain text box, which Grammarly Desktop and similar tools can read and correct. A correction you accept goes into the file and the preview like any other edit. Turn it off again to get the full editor back.

### Tabs (issues #53 and #54)

A middle click closes a tab. Right-click a tab to pin it, close it, close the others or the ones to its right, or copy its path. Pinned tabs stay at the left and come back when you reopen the project. Settings → Close button on tabs shows the × always, only on the active tab and under the pointer, or never.

Reopening a tab you had closed, by clicking the file in the file tree, sometimes left "No file selected". That is fixed.

### Folded sections are remembered (issue #55)

Folds are kept for each file and project, after closing the tab, switching projects or restarting Hilbert.

### Tagged comments (issue #56)

A comment such as // TODO: add a figure or // QUESTION (Kazi, 05/12/2026): move this chapter first? is a note to yourself that never reaches the PDF. Hilbert colours the tag, marks it in the scrollbar, and lists every one in the new Comments tab next to File Outline, for the open file or the whole project. Click one to go to its line. The form is the one Typesetter uses, so the notes carry over between the two editors.

To write one, type // and pick a tag (TODO, NOTE, FIXME, HACK, CHECK, QUESTION) from the list, or press Ctrl+Shift+T (⌘⇧T on a Mac) to add one at the end of the line. Hilbert fills in today's date, and your name if you set it in Settings → Snippets. You can add your own tags there too, such as IDEA or CITE.

### Snippets

Type a snippet's name and pick it from the list to insert it, then press Tab to move between its blanks. Document snippets start with #, such as #fig, #tab, #eq, #align, #thm or #doc, so ordinary words never expand. Maths snippets, such as fr, int, sum, lim, pdv, mat, cases or ket, work inside $…$.

Settings → Snippets (also Edit → Snippets...) lists the built-in snippets, and you can switch any of them off. You can write your own, or import a VS Code snippets file such as typst.json, and export yours in the same format.

---

## 0.2.13

You can open the file an #include points at, or create it if it is missing. The file tree lists folders first, and printing prints the preview. The Feynman studio can now draw loop-integral notes and hadron-correlator figures. A saving bug from 0.2.12 is fixed.

### Saving after another program changed a file

In 0.2.12, after another program changed a file you had open and Hilbert reloaded it, your next change was not saved. Hilbert said the file had changed outside Hilbert, the change it had just taken in, and asked you to compare versions. Now a reload counts as the version Hilbert last saw, and saving carries on as normal.

### Open the file an #include points at (issue #50)

Ctrl+click (⌘-click on a Mac) a path in #include or #import, or in image(), read(), csv(), json(), bibliography() and the other functions that read a file, and Hilbert opens it. You can also right-click the path and choose Open File. An image or a PDF opens as a preview. A package import such as "@preview/cetz:0.4.2" opens that package's page on Typst Universe.

If the file does not exist yet, the menu says Create File… instead. If creating it would also make a new folder, Hilbert tells you first and asks you to check the path for a typo. When a folder with a close name already exists, such as content/ch-3 when you wrote content/ch3, it names that folder. Cancel creates nothing.

### Folders first in the file tree (issue #52)

Every folder in the file tree now lists its subfolders before its files, as most file managers do. To go back to plain name order, turn off View → Folders First in File Tree, or right-click an empty part of the tree.

### Printing (issue #48)

Ctrl+P (⌘P on a Mac) and File → Print PDF Preview now print the compiled PDF at its own page size. Before, they printed the app window.

### New files get .typ (issue #49)

A new file named without an extension gets .typ, so "notes" becomes notes.typ. A name that already has an extension, or starts with a dot, stays as you typed it. For files such as Makefile, untick the box in the New File dialog. Hilbert remembers the choice.

### Toggle comment with several cursors (issue #51)

Toggle comment (Ctrl+/, or ⌘/ on a Mac) now comments every line that has a cursor, not only the line of the main one.

### Feynman studio

For loop-integral (IBP) notes:

- A line can bend as a true circular arc.
- A line can carry a momentum arrow beside it, a label past its end for an external leg (p_1 … p_4), and dots that raise that propagator's power.
- A line can be faded (dotted grey, for a cut line in a spanning tree) or hidden.
- A circle can be cut into arcs at the vertices on it.
- Number lines labels the internal lines 1, 2, 3 in the order you drew them.
- New examples: the one-loop bubble and box, and a two-loop graph with lines numbered and with two of them cut.

For hadron-correlator figures, as in lattice notes:

- A new Oval tool. An oval can be filled flat, hatched, or with a 3-D shading made from its colour, and the fill can cover only one half. Its outline can be plain, dashed, wavy or coiled, with flow arrows. Circles get the same shading and half fills.
- A vertex can be a dot, a cross (an insertion), an open circle, or hidden.
- A line can bend as half an ellipse, so it leaves its ends square, like the outline of a hadron.
- Split line at a point cuts a line in two along its exact curve, so part of it can have another colour or label.
- New examples: the proton three-point function, the fixed-sink sequential source, and three baryon contraction panels (current on a line, exchanged, and a disconnected loop).

Editing:

- Select several elements with Shift-click, a box dragged on empty canvas, or Ctrl+A (⌘A on a Mac). Then drag any of them to move them all, duplicate them with Ctrl+D (⌘D), delete them, or change their colour, thickness or style together.
- Scroll on the canvas to zoom, and hold Space and drag to move around. The button showing the zoom level goes back to 100%.
- Clicking an element no longer nudges it.

The labels on the canvas show arrow(p) as p⃗ and Typst subscripts such as x_(1 2), as the document will.

### Building from source

npm run desktop in a git checkout no longer opens a blank window. This fix was contributed by Excustic (#47).

---

## 0.2.12

Writing maths by hand is smoother, Linux draws much faster on many machines, and there is a Christmas theme.

### Writing maths by hand, smoother

The pad no longer jumps while you write (issue #45). It used to sit in the middle of the window, so each time the preview under it changed height, the pad moved under your pen. Now it stays still.

Long formulas no longer make the ink choppy. The handwriting model now reads in the background, so the pen never waits for it, however long the formula is.

The pad now looks like the ink2latex demo. Above it are Undo, Pen, Eraser, Clear, Picture and Paste. The eraser removes a stroke you touch, and the eraser end of a pen works too. Below it, "Read when I pause" reads by itself as before. Turn it off and use Read now if you would rather convert only when you ask.

### Draw a Symbol is now part of Write Maths by Hand

The same pad reads a single symbol. A symbol on its own is easy to misread (an integral sign can look like an S), so when you write one, Hilbert also shows its next best guesses to pick from. Ctrl+Shift+Y (⌘⇧Y on a Mac) and the toolbar button now open Write Maths by Hand. A few symbols the model never learned (up and down arrows, therefore, star and ℓ) can no longer be drawn. Type them or use the symbol picker.

### Linux: faster drawing on most machines

To stop the window coming up black with some graphics drivers, Hilbert drew every frame on the CPU on every Linux machine. On many machines that made typing and scrolling lag badly (issue #46, whose reporter found the cause). Now Hilbert does that only where a black window is likely: NVIDIA and nouveau drivers, virtual machines, and machines with no GPU. Intel and AMD get fast GPU drawing.

Settings now has GPU drawing, with Automatic, On and Off. If you use an NVIDIA card and the window is slow rather than black, set it to On and restart Hilbert. If the window ever comes up black, start Hilbert with HILBERT_SOFTWARE_RENDERING=1 and set it back to Off. Help → Copy Diagnostics shows which one was chosen.

### A Christmas theme

A small lit tree in a cold room, seen through a window that has frozen over, with frost on the glass and snow outside. The buttons are frosted ice. Choose it with the theme button at the top, or in Settings → Theme.

### SpanNote

About now links to SpanNote, a handwritten notes app by the same author. It is for Android only.

---

## 0.2.11

You can now write maths by hand, or use a picture of it, and get Typst. On Linux you can also hide Hilbert's own title bar.

### Write maths by hand

Insert → Write Maths by Hand opens a pad. Write a formula with a pen, a finger or the mouse, or several lines of a system of equations. When you pause, Hilbert reads it and shows the Typst in a box you can edit, with a preview made by Typst itself, and Insert puts it in your document. If the Typst does not compile, Hilbert uses the LaTeX through mitex instead, so what you wrote still goes in.

It reads pictures too. Choose a photo, screenshot or scan with From a picture, paste one (Ctrl+V, or ⌘V on a Mac) or drop it on the pad. Hilbert traces the writing back into strokes, shows them on the pad so you can fix any, and reads them the same way. It can read printed formulas from a paper or a screenshot too.

The reading is done by ink2latex, a small model that runs on your own computer. Your writing never leaves it. The model is not part of Hilbert: the first time, the pad offers to download it (about 48 MB) into Hilbert's data folder. Its weights were trained on Google's MathWriting set, so the handwriting feature is for noncommercial use, with credit. Everything else in Hilbert stays MIT.

### Draw a Symbol knows your handwriting better

Once the model is downloaded, Draw a Symbol lists its guesses first and the old matcher fills in after them. On real handwritten symbols the right one now comes first far more often. Without the model, Draw a Symbol works as before.

### Hide the title bar on Linux

On Wayland, GTK draws a title bar on every window, and a tiling window manager such as sway cannot take it away (issue #43). Settings now has "Hide Hilbert's own title bar" in the Linux app. It takes effect the next time Hilbert starts, and your window manager then moves and resizes the window.

---

## 0.2.10

This release is about one thing: Hilbert must never lose your files.

### Delete moves to the Trash

The file tree is the real folder on your disk. Deleting from it used to remove files for good, after asking only "Delete N items?" (issue #42). Now it moves them to the Trash (the Recycle Bin on Windows), where you can get them back. Where there is no Trash, they go to the project's hidden .hilbert/trash folder, and if even that fails, nothing is deleted. The question now says that the files leave the folder on your disk, pressing Enter no longer confirms it, and the button on each row is a trash icon.

### Close Folder

File → Close Folder clears the list and goes back to Hilbert's own folder without touching any file.

### Nothing is replaced without asking

New File, new whiteboards, Open File, Import Folder, uploads, fonts, data import, dragging files in, Compress, templates, setting up git and pictures from code cells no longer write over a file that is already there. Where it makes sense Hilbert asks first, and the old file goes to the Trash. Opening or closing a folder saves what you typed first.

### Getting files back from History

Hilbert keeps every version of files you edit in it outside the project. scripts/recover-from-history.py writes them back out into a folder of your choice.

---

## 0.2.9

Export now suggests the name of your document and not the name of the folder. The preview takes in each new PDF faster. Using Hilbert from a web browser is much safer now. And a rare case where the last words you typed could disappear is fixed.

### Export uses the document's name

Opening a folder and then a file in it, Save As / Export suggested the folder's name for the PDF (issue #41). It now suggests the name of the main file, which is the file that is actually exported, so `myfile.typ` gives `myfile.pdf`. Only Project export, which zips the whole folder, keeps the folder's name. The export window also says which file it exports. A name you type stays when you change the format. The download button in the preview uses the same name too.

Export now saves your open files first, so the exported file has everything you typed. If a question about a file changed outside Hilbert is still waiting, export stops and tells you to answer it first, so nothing is exported with your newest text left out.

### A quicker preview

The preview used to start a new PDF reader in the background for every compile. It now keeps one and reuses it. Taking in each new PDF went from about 40 to 90 ms down to a few ms, so each update reaches the screen about 40 ms sooner on a Mac and about 100 ms sooner on Linux.

### A safer browser mode

When you serve a project to browsers with `hilbert --serve` (Help → Use in a Browser), people signed in from a browser could do more on your computer than they should. Now:

- they cannot read or change anything in a `.git` folder, where a changed setting could make git run a program on your computer
- copying the project to another folder on your computer is turned off for them
- git push only goes to network addresses, never to another folder on your computer. Odd addresses that git would read as options are refused
- adding a Python, Julia or Wolfram program is turned off when running code is turned off
- if the desktop app and a browser change the same file, the browser now asks which version to keep instead of saving over the desktop's change
- the Use in a Browser window now says plainly that over plain http on a network the sign-in token is not encrypted, so use it only on a network you trust or use HTTPS or an SSH tunnel

### Fixes

- Hilbert checks every two seconds whether an open file changed outside it. If one of your own saves finished while that check was reading the file, the check could put the older copy back and the words you had just typed disappeared from the editor. The check now notices the save and waits for the next round.
- A text file uploaded into a shared project no longer races with saves of the same file. Large pictures no longer hold up saving in other windows while they are written.

### Install or update

If you already have Hilbert from a download, it offers this update on its own. Package managers:

```bash
winget upgrade --exact --id Aburousan.Hilbert      # Windows
brew upgrade --cask hilbert                        # macOS
sudo apt update && sudo apt install hilbert        # Debian and Ubuntu
```

With Rust installed, `cargo install --git https://github.com/aburousan/hilbert-editor --features embed-ui` builds it from source and installs it as `hilbert`.

---

## 0.2.8

The Problems list now clears the moment you fix a mistake. A file your document reads, changed outside Hilbert, now shows in the preview by itself. Opening Hilbert's own address in a browser explains what to do instead of showing an editor that cannot save, and Help has a new way to use Hilbert in a browser. The preview is a little quicker on small and medium documents. And there is a new theme for the Pujas.

### Fixed mistakes leave the Problems list straight away

After fixing a mistake, the red Problems list could stay for a few seconds, or until you typed again (issue #38). Two things were behind it. When tinymist took longer than Hilbert waited for it, Hilbert showed its previous answer as if it were current and did not ask again. And compile errors stayed until the next compile, a full compile delay later. Hilbert now waits for tinymist's answer for the text you have now, and once tinymist has checked that text and found nothing wrong, compile errors in the open file from an older version of it go too. Errors from compiling the text as it is, or in other files, always stay.

### Files changed outside Hilbert reach the preview

If your document reads a file with `#read`, shows an image or cites a `.bib`, and that file changed outside Hilbert, the preview stayed as it was until the next keystroke (issue #39). Typst had already recompiled; Hilbert just never fetched the result. It now does, within about a second, and once per change.

### Using Hilbert in a browser

The address the desktop app uses for its own window is private to it, so a browser opened on it showed an editor that could neither open nor save anything (issue #40). It now shows a page explaining that. To work in a browser, or to let people who have not installed Hilbert join you, choose Help → Use in a Browser. It writes the command that serves the project you have open to browsers, with a fresh sign-in token: run it in a terminal, open the address it gives and sign in. There is an option to let other computers on your network connect, with running code from the document turned off for them. The collaboration guide has the details, including HTTPS for live co-editing between browsers.

### A slightly quicker preview

With the fastest compile-delay setting, Hilbert now waits 50 ms after you stop typing instead of 100 whenever saving, compiling and redrawing have all been quick, which takes about 50 ms off each update on small and medium documents. Slower machines and longer settings keep the delay you chose.

### The Puja theme

A field of kash flowers under a golden evening sky, for Durga Puja. Choose it with the theme button at the top or in Settings → Theme. The picture is painted by Hilbert's own code, not taken from a photograph.

### Install or update

If you already have Hilbert from a download, it offers this update on its own. Package managers:

```bash
winget upgrade --exact --id Aburousan.Hilbert      # Windows
brew upgrade --cask hilbert                        # macOS
sudo apt update && sudo apt install hilbert        # Debian and Ubuntu
```

With Rust installed, `cargo install --git https://github.com/aburousan/hilbert-editor --features embed-ui` builds it from source and installs it as `hilbert`.

---

## 0.2.7

Your work now survives a crash or a forced restart, and versions you keep with Ctrl+S (⌘S on a Mac) survive closing Hilbert. You can compare a version with the file before restoring it, and a restore can be undone. Typing stays smooth while the preview catches up, most of all on slower machines. The first double-click after opening a project answers straight away. And Hilbert can now be installed with Cargo.

### Nothing typed is lost to a crash or a forced restart

A Windows update restarted someone's laptop and hours of work could not be brought back (issue #37). Three things were behind it. A save was not pushed all the way to the disk before Hilbert moved on, so a machine going down at the wrong moment could leave the file empty or old. The copy Hilbert kept of text not yet saved lived in the page's own storage, which is tied to the port the app happened to get; after a restart on a different port the copy was there and could not be found. And versions kept with ⌘S lived only in memory.

Saves now wait until the disk confirms them. The copy of unsaved text is kept in Hilbert's own folder, where the next start finds it whatever port it runs on, and is offered back when you open the project again. Switching to another app saves at once instead of after the usual pause, and closing the window keeps a last copy on its way out.

### Version history you can see before you restore

⌘S keeps a version, and the newest forty of each file now stay across restarts. Settings has a new choice, Keep a version in History, which can also keep one every 1, 5, 10 or 30 minutes while you work, for files you have actually changed. The History panel (the clock button at the top right) shows the chosen version beside the file as it is now, with the unchanged parts folded away. Restoring keeps what was there first as a version of its own, so a restore can be undone.

### Typing stays smooth while the preview catches up

With a short compile delay the preview recompiled every few keystrokes and redrew itself on top of the typing, which on a slower machine meant keys arriving late. The preview now measures how long it takes to redraw on your machine and, while you are typing, waits for a pause at least that long, never more than three seconds. On a fast machine that changes nothing; on a laptop without a working GPU it removed about four fifths of the stalls while typing. Pages off screen and the text used for selecting and double-clicking are brought up to date once you pause or move the pointer over the preview. On Linux, where WebKit has no GPU to draw with (a virtual machine, `ssh -X`, missing drivers), Hilbert now switches to plain drawing, which cut the stalls a further 40% there; `HILBERT_SOFTWARE_RENDERING=1` asks for it anywhere.

### The first double-click after opening

Jumping from the preview to the source lays the document out inside Hilbert, and the first time that took a second or more. It now happens in the background as soon as a project opens, so the first double-click is as quick as the rest.

### Two windows, one file

Two windows saving the same file at the same moment could both pass the check that the file had not changed and the second would silently overwrite the first. The check and the write now happen together, so one wins and the other is told the file moved on.

### Linux: two builders no longer crash the window

On Linux machines where WebKit draws without a GPU (a virtual machine, a remote desktop, missing drivers) opening the Feynman or the Flowchart builder crashed the page a moment later, and the window went blank. Both drew their background grid with an SVG pattern, which WebKit cannot draw there; they now draw plain lines, which look the same. The whiteboard could also lose a shape added from the palette in its first moments on such a machine, while it still reported the drawing as saved; palette edits now always count as changes.

### A crash no longer leaves a compiler running

If Hilbert was killed outright, its `typst watch` went on compiling the project in the background, and reopening the project started a second one writing the same preview. The next start now stops the one left behind (macOS and Linux).

### Install with Cargo

Anywhere with a Rust toolchain:

```bash
cargo install hilbert-editor
```

It installs as `hilbert`, with the interface inside the binary. On Linux the build needs the WebKitGTK development files first: `sudo apt install libwebkit2gtk-4.1-dev build-essential libxdo-dev libssl-dev librsvg2-dev`. A Cargo install does not update itself; run the command again for a new version.

### Other ways to install or update

Windows, with winget:

```powershell
winget install --exact --id Aburousan.Hilbert
winget upgrade --exact --id Aburousan.Hilbert
```

macOS, with Homebrew:

```bash
brew install --cask aburousan/hilbert/hilbert
brew upgrade --cask hilbert
```

Debian and Ubuntu, from the apt repository:

```bash
curl -fsSL https://aburousan.github.io/hilbert-apt/hilbert-archive-keyring.asc \
  | sudo gpg --dearmor -o /usr/share/keyrings/hilbert-archive-keyring.gpg
echo "deb [arch=amd64 signed-by=/usr/share/keyrings/hilbert-archive-keyring.gpg] https://aburousan.github.io/hilbert-apt stable main" \
  | sudo tee /etc/apt/sources.list.d/hilbert.list
sudo apt update && sudo apt install hilbert
```

If you already have Hilbert from a download, it offers this update on its own; the AppImage, the Windows installers and the macOS app all update in place.

---

## 0.2.6

Double-clicking text in the preview now finds the exact place it was written, equations included, instead of guessing. Hilbert opens the file you asked for rather than the last one you had. `.typ` files are registered with the system, so Open With lists Hilbert and actually opens the file. And there is a new theme, Cosmos, with the cosmic microwave background behind your work.

### Double-click finds what you clicked

The jump from the preview to the source used to match words between the PDF and
the file, which is a guess: a word that appears twice, a symbol in an equation,
or a heading number could all send you to the wrong line. Hilbert now lays the
document out the same way Typst does and asks which piece of the source produced
the glyph under the pointer. Letters inside equations, sub- and superscripts and
large brackets all land where they were written.

When the preview on screen is older than the file, because you edited while it
was recompiling, the answer is checked against what the page actually shows, and
Hilbert falls back to the old matching rather than jumping to the wrong place.
Arabic, Hebrew, Bengali, Chinese and Greek on the same page all land on the word
you clicked.

### The file you open is the one that opens

Opening reads a file and then switches to its tab. Click a large file and then a
small one, and the large one could finish reading last and take the editor back
to it. The file clicked last now always wins, and a read still running from a
project you have just left no longer opens a tab in the new one.

Open With on macOS used to start Hilbert and drop the file, because it arrives as an event rather than a
command-line argument. Opening a file while Hilbert is already running hands it
to the open window instead of starting a second copy, several files at once all
open, and a file from another folder brings its own project with it. If putting
the last session back is slow at startup, the file you opened still comes first
and the old project does not replace it afterwards.

### Title and document details

Insert → Title now writes `#set document(title: [...])` followed by `#title()`,
the way Typst intends, so the PDF's metadata and the heading on the page come
from one place. On a Typst older than 0.15 it falls back to the previous form.

### Slides and pictures

A picture can be added from anywhere on your computer without leaving the dialog,
by choosing it or dropping it in. It is copied into the project's `images` folder
under a name of its own, so it never replaces a picture already there, not even
one whose name differs only in capitals. A half-finished copy is never left
under the real name.

In the slide builder, a layout waiting for pictures compiles and shows a box
saying what is missing instead of an error about a path you never typed. A pair
with only one picture chosen is sized by that picture's shape, as on the canvas,
rather than as half the width, which let a tall picture run off the slide. A
tall picture picked into a wide box shrinks to fit, and anything still off the
bottom of the slide says so.

### Cosmos

A dark theme with a map of the cosmic microwave background behind the editor and
around the preview, drawn from a simulated sky rather than a stock image. The
page itself stays white and the text stays readable. Buttons on an accent
colour now use the theme's own text colour, which also fixes white-on-orange
and white-on-bright buttons in Midnight and High Contrast.

---

## 0.2.5

Double-clicking an equation number in the preview lands on that equation now, not the nth block. Proofreading runs one pass at a time rather than one per keystroke. Every ready-made equation is checked against Typst. And the icon is visible again on dark Windows themes.

### Preview and source stay in step

Clicking an equation number used to count block equations and land on the nth
one, which is only right in a document where every block is numbered. It now
reads the number the equation actually carries. Words are matched by their share
of a span rather than by the whole span, so clicking one word in a run no longer
selects its neighbour.

Two windows used to write their preview to the same file, and two different main
files to the same dependency list. Both are keyed per window and per entry point
now. The second was why following a link into another file could report a
compile error that was not there.

### Proofreading no longer piles up

A long document was proofread once per keystroke, each pass loading the same
150 MB of dictionaries and none of them cancelled. One pass runs at a time now,
a pass overtaken by a newer edit is dropped rather than run, and a superseded
request is cancelled rather than left to finish unread. Asking whether
proofreading is available no longer counts as newer work, so the question can
no longer cancel a pass you are waiting on.

### The Insert menus produce code that compiles

Every ready-made equation in the three menus is compiled against Typst as part
of the test suite, once without the physica package and once with it. That
caught a Wilson-loop entry using `expval` without asking for the import, which
inserted an equation that could not compile.

Where a preamble line goes is now decided by counting brackets rather than by
reading one line at a time. A `#set page(...)` written across several lines has
a first line that looks like preamble and a second that does not, so an import
added by the pinit or page-setup items landed inside the function call. The
Feynman and diagram builders hand their cetz import over to be placed at the top
once, instead of pasting it at the cursor for every diagram.

### Smaller things

One drag of the Feynman builder's Bend slider is one undo, rather than forty.
The icon carries its coloured badge at every size, so it is no longer an
invisible black glyph on a dark Windows taskbar. Python equation mode reads the
code with Python's own parser and prints through SymPy, so multi-line
expressions, assignments and function bodies keep their meaning. Arabic-Indic
digits and combining marks no longer decide a line's writing direction before
its first letter. The About dialog offers UPI alongside GitHub Sponsors, because
Indian cards are routinely refused by international card processors.

---

## 0.2.4

Spelling now follows the language you write in: say so with
`#set text(lang: "fr")` and Hilbert fetches that dictionary once, from
ninety-eight. Double-click in the PDF lands where you clicked — four separate
things were sending it elsewhere. And a new view draws what your document
refers to.

### Writing in a language other than English

English is built in. Everything else comes from **App Settings → Spelling**,
which lists ninety-eight dictionaries from the LibreOffice collection and
downloads the one you ask for, licence files and all, after which it works
offline like the rest of the app.

Fourteen of those word lists are not UTF-8 — German, Polish and Brazilian
Portuguese among them — and a list decoded the wrong way still loads, then
reports every accented word in the language as a misspelling. Hilbert reads the
encoding each dictionary declares, and there is a test that downloads seven
languages and checks each accepts a real word and rejects a near-miss.

Where you have no dictionary for the language, the panel says so rather than
staying quiet, because silence there reads as a clean bill of health. Grammar
and style remain English only — the rules behind them are built for English —
and the dialect follows the region, so `region: "GB"` gets British rules.

### Proofreading that argues less

Every finding can now be put aside, not only misspellings. **Ignore** takes the
whole group with it, and identical findings collapse into one row with a count,
so a complaint that repeats forty times is dismissed once. `All → …` fixes every
occurrence in a single undo step, and **+ Dictionary** still keeps a word for
good.

Two kinds of noise are gone. Acronyms and code-style names — `CMB`, `LaTeX`,
`arXiv` — are no longer sent to the dictionary, because no general word list
will ever hold the vocabulary of a particular field. And a paragraph that opens
in lower case after a display equation, a table cell or a line break is no
longer reported as a sentence that should have been capitalised: a sentence
starts where the last one ended. On a forty-page paper that was a sixth of
everything the proofreader had to say.

### Seeing the cross-references

**View → Label Graph** draws the document's skeleton: every `<label>` as a
point, every heading as a bar, and an arrow from a section to each label its
prose refers to. Hover one and everything else fades to just that label and what
touches it; double-click to open it.

The panel down the side lists what is wrong rather than what is there —
references to labels that do not exist, labels defined twice, and labels nothing
refers to. The first two are errors a compiler either ignores or reports far
from where you made them.

### Double-click in the PDF

Four separate things were sending it to the wrong place.

An included chapter was read as a document of its own, so every cross-reference
in it came back as missing and the Problems panel filled with errors that were
not there. Hilbert now tells the language server which file the preview
compiles.

A click inside one line of rendered text was resolved by cutting the line into
equal shares per word, so a click on the first word of "rearrangement of the
terms." landed on the third. The character under the pointer decides now, which
also makes right-to-left work without a special case.

A numbered equation was found by counting `$ … $` in the source, which assumes
every block equation is numbered. Papers are full of ones that are not, so the
count ran ahead of the numbering and the jump landed several equations early.
Typst is now asked what it actually printed. Clicking a superscript lost the
number altogether, for its own reasons.

And a repeat count read from the pages the preview happened to have rendered was
compared against the whole source; when the two matched by coincidence it
decided the jump outright, overruling words that plainly agreed.

### Underneath

A compile that has to be stopped now takes its children with it rather than
leaving them running. Installing a template stages into a scratch directory and
asks before replacing a folder that already has files in it. Scratch directories
are no longer guessable, which matters on a shared machine.

## 0.2.3

This carries the same fixes as 0.2.2 and nothing else. 0.2.2 went out as a
pre-release for one tester, which means the updater never offered it to anyone
— so if you are on 0.2.1, this is the build that actually reaches you, and
everything in the 0.2.2 section below is new to you.

The short version: typing quickly no longer rearranges your text, the syntax
colouring no longer goes flat every time auto-compile fires, a long document no
longer stalls while you type, and Reveal in File Manager opens the right folder
on Windows.

What is new since 0.2.2 is only in the repository, not in the app: Hilbert now
has a Dockerfile, contributed by Héctor Flores, for running it in a browser
without installing anything. It wraps the hosted mode the binary already had
(`hilbert --serve`), so the container signs you in, serves the interface and
runs the compiler on one port. See the README.

Both of the typing fixes are now covered by a test that drives a real editor at
30 ms a keystroke and checks every character landed where it was typed
(`npm run test:typing`). The bug it guards against passed every unit test we
had, so the test deliberately uses a document heavy enough to reproduce the
conditions it needs.

### Worth knowing, if you missed it

Hilbert has been able to write right-to-left since 0.2.0, and people who
upgraded straight past it may not know. Each line takes its direction from the
first real letter in it, so Hebrew, Arabic, Persian and Urdu lines start at the
right edge with their punctuation on the correct side, while an English line in
the same file is unaffected. There is a switch in the settings if you would
rather force one direction, and the bidi marks are on the Insert menu for the
lines the heuristic gets wrong.

---

## 0.2.2

### Typing quickly rearranged the text

Reported on Windows with auto-compile at 0.1 s and again at 1 s: letters
swapping places as you write, and the syntax colouring dropping out for a
moment at the same time. Typing "for good measure." could leave "for god
measure.o" in the file — the o moved to the end of the sentence.

The editor and the app keep separate copies of the text, and the app's copy is
committed a render after the keystroke that caused it. Type slowly and it
catches up before anything notices. Type at speed and it doesn't, and the app
was writing its older copy back over the buffer — removing the character just
typed, which then reappeared wherever the cursor had got to. The fix in the
previous build made this quieter rather than better: it changed a visible
whole-document flash into a single character moving silently, which is worse.

The buffer is now seeded once and written by nothing else, the way a shared
session already worked. Text arriving from disk or from a collaborator still
reaches the editor; an echo of the writer's own keystrokes does not. Measured
on a 228-page document, typing at 60 ms a key: before, 30 frames with the
colouring gone, 495 with the spell-check underlines gone, and the sentence
scrambled; after, none, none, and every character in order.

### Reveal in File Manager opened the Documents folder

On Windows this went to Documents instead of the file, every time. Two separate
causes. Revealing the *workspace* asked Explorer to select the project folder,
and selecting a folder opens its parent — which for a project under Documents
is Documents. Revealing a *file* broke whenever the path contained a space,
because Explorer reads everything after `/select,` itself and does not
recognise the quoted form Rust produces for an argument with a space in it.

A folder now opens, and a file is highlighted inside the folder that holds it.
macOS and Linux follow the same rule, since revealing a folder there had the
same off-by-one-level behaviour.

### A long document no longer stalls while you type

The preview rebuilt every page's text layer and re-read every page's text for
the word count on each compile. On a 228-page document that was about eight and
a half seconds of work per keystroke burst, for pages nobody was looking at.
Pages now get their text when they come into view, the rest are filled in
quietly once the typing stops, and the word count waits for a pause. Typing
latency on that document went from 130 ms a keystroke to 28 ms, and the
window no longer stops responding at all.


### Syntax colours going flat for a moment on every auto-compile

On a long document the editor would blink to plain, unhighlighted text as
auto-compile fired — colours gone, spell-check underlines gone, letters
appearing to shift — and come back a fraction of a second later. At a
half-second compile interval it was happening often enough to be hard to write
through.

The editor takes its text from the app as a property, and the layer between the
two brings them back into step by replacing the whole document in a single edit
whenever they disagree. Monaco reads a whole-document replacement as every line
being new, so it throws away the tokens for the entire file and every marker in
it, then paints plain text until it has worked through the file again. On a
short file that is a frame; on a manuscript, with a compile and a PDF re-render
already on the same thread, it is long enough to watch. And it landed on the
beat of auto-compile because saving is what makes the app's copy of the text and
the editor's copy disagree in the first place.

Now the two are reconciled before that layer looks, and only across the span
that actually differs — the same kind of edit typing a character makes. The
shared head and tail of the document are left alone, so their tokens and markers
survive. Measured on a 62-page document with a word changed behind the editor's
back: before, the file went to a single colour and lost all its underlines for
about a second; after, neither changes at all.

Registering the Typst language a second time had the same effect on colours, and
that happened once for every editor that opened. It now happens once.

---

## 0.2.1

### "File changed outside Hilbert" when nothing outside Hilbert had touched it

Hilbert saves as you type, and it could have two saves of the same file in the
air at once — the one compile-on-type started, and the one the next keystroke or
a `Ctrl+S` started before the first had answered. The second carried a
precondition the first had already made obsolete, and the server answers that
the same way it answers a genuine outside edit. So the app announced that the
file had changed outside Hilbert, showed you its own two versions to choose
between — which is why the two panes looked identical — and offered to put the
older one back.

It took a slow write to make this common, which is why it was reported from a
Google Drive folder: anything that holds a write for a moment, a synced folder,
a network share, an antivirus filter driver, leaves the next save alongside the
last one every time. On a plain local disk the window is narrow, which is why
others saw it only now and then.

Saves for one file now go one at a time, and only the newest one waiting is
kept: the others were only going to write text it already contains. That also
fixed a lag nobody had reported — with writes taking a second each, the file
used to trail the editor by fifteen seconds after typing stopped, and now
settles in one. The file-watcher no longer inspects a file while a save of our
own is on its way to it, since the write reaches the disk before its reply
reaches us and in that gap our own text looks like somebody else's.

A real outside edit still stops and asks, and the version it offers to keep is
now what is in the editor at that moment rather than a snapshot from when the
save started — that snapshot could be a few keystrokes behind, so the button
meant to protect your work could undo the last thing you typed.

### Shared sessions no longer ask you to resolve your collaborators' text

The same conflict prompt could appear during a shared session, where it made
even less sense: everyone's edits are already merged in the buffer, so there
were never two sides to choose between. A save rejected in a session was retried
against the file's new hash, but in a session the file is being written by
everybody, so it could change again before the retry landed — and that second
rejection reached the person as a prompt. The session's buffer is now written
straight out, which is the decision the app had already made. In a two-person
test, twelve characters typed at once from each side: before, both people got
the prompt and only half the text ever reached disk; now neither does and all of
it does.

### A scrollbar no longer lands on top of the document tabs

Open enough files that the tabs overflow and moving the pointer over them made a
horizontal scrollbar appear across the row, in a row thirty-four pixels tall
with nowhere to put one. Which way it got in the way depends on the desktop:
with GTK's overlay scrolling on, the default, the bar is painted over the tabs
and comes down across the close buttons; with it off it takes twenty-two real
pixels and pushes the strip to fifty-six. The bar is gone in both cases. The
wheel scrolls the strip instead, and selecting a file that has scrolled out of
sight brings it back into view.

### Moving between open files without the mouse

`Ctrl+Tab` steps forward through the open files and `Ctrl+Shift+Tab` back;
`⌘/Ctrl+PageDown` and `PageUp` do the same, as does `⌘⌥←/→` on macOS. `⌘1` to
`⌘8` jump straight to a file by position and `⌘9` is always the last one,
wrapping round at either end. None of them fire while a dialog is open.

### Slide Studio keeps up with long decks

Moving anything on a slide used to re-render every thumbnail in the rail, so the
cost of a drag grew with the size of the deck: at 120 slides a single frame took
14 ms of a 16.7 ms budget, and it showed. Now only the slide being edited
re-renders, and a drag costs the same whether the deck has six slides or a
hundred and twenty — 6.3 ms at 120 slides, down from 14.1.

Undo got two fixes along the way. Dragging a slider used to push one history
entry per pixel of travel, so a single gesture flushed everything you had done
before it out of the sixty-entry history; one drag is now one entry. And typing
into an element on the canvas made no entry at all, so undo skipped straight
past whatever you had written.

### Two pictures, one height — on slides, and correctly

The Slide Studio's Image tool now shows the actual picture rather than a hatched
box with a filename in it, at the aspect ratio the file really has, so the
rectangle you drag is the one that ends up on the slide. Pairing two images side
by side at matching heights, which the document Image Placer gained in 0.2.0, is
now on slides too, with a template to start from.

The document version needed fixing while this was being built. It came out
right only when both pictures happened to be more than 100pt wide — narrower
ones measured at their own size, which threw off the widths and left the heights
visibly unequal — and filling in only one of the two captions made the document
fail to compile at all. Both are fixed.

---

## 0.2.0

Notebook code now runs inside a real sandbox. You can write right-to-left. Plots
can be vectors, not just pixels, and updating no longer looks like it has hung.
Proofreading no longer takes the editor down with it, the outline folds, and the
diagram builder knows about Wilson lines.

### Code you run is confined by the operating system

Until now the only thing between a notebook cell and the rest of your machine
was a list of patterns: text mentioning `subprocess` or `socket` was refused, and
anything that got past was on its honour. That is a guardrail, not a boundary,
and it had the two failure modes guardrails have — it turned away perfectly
ordinary code for saying `os.environ`, and it would not have stopped anyone who
meant it.

Runs now happen inside a box the kernel enforces. On Linux that is bubblewrap:
the cell gets its own process, IPC and hostname namespaces, an empty network
namespace, a read-only view of the disk with `~/.ssh`, `~/.gnupg`, `~/.aws` and
the other credential directories replaced by empty ones, and exactly one place it
can write — its own run directory. macOS gets the same two guarantees, writes
confined and no network, through Seatbelt. Figures still reach your document:
the app copies them out afterwards, the cell never touches `assets/` itself.

Because the kernel is holding that line, the pattern list steps aside where a
sandbox is active. Code that was refused for mentioning `shutil` or `os.environ`
runs now.

Python and Julia are confined. Wolfram is not, and that is deliberate:
`wolframscript` launches a separate kernel over a loopback socket and works out
which kernel to start from state outside the run directory. Confined, it does not
start; given just enough to start, it silently runs a different version of
Mathematica than the one you get in a terminal. Quietly changing which kernel
does someone's algebra is worse than leaving it alone, so Wolfram keeps the
pattern list as its guard, exactly as before.

Two things change for you. A cell has no network, and a cell cannot write outside
its run directory — so a script that downloaded a dataset mid-run, or wrote a CSV
next to the document, needs adjusting. `HILBERT_SANDBOX_NET=1` gives the network
back, `HILBERT_SANDBOX=off` turns the whole thing off, and App Settings →
Interpreters says which of these is in force. Windows has no sandbox available,
so there the pattern list still applies and the app says so.

### A hosted server is stricter about who is who

If you run Hilbert as a shared server (`--serve`), four things changed.

It will not run code it cannot confine. Install `bubblewrap` alongside it; the
supplied systemd unit needed loosening in two places for that to work, and
`deploy/hilbert.service` now has both, with the reasons written next to them.

Signing in no longer hands the browser the server's own API token. It gets a
signed session that says when it expires, and the server checks that rather than
trusting the browser's word — sessions used to be valid forever once issued.
`POST /auth/revoke-sessions` ends every session at once without changing the token
everyone signs in with, and `POST /auth/logout` ends just one.

A cell could name a figure like `../../../something.png` and have the server move
that file into the project. It cannot any more.

Wrong passwords now slow the next attempt down, "open this link" no longer asks
the *server* to open it, and `HILBERT_PUBLIC_HOST` lets you pin the name the
server should be reached by.

### Writing right-to-left

Hebrew, Arabic, Persian and Urdu were awkward in two separate places, and each
needed its own fix.

In the editor, every line was laid out left-to-right whatever you had typed into
it, so a Hebrew sentence ran from the wrong margin with its full stop stranded on
the wrong side. Each line now takes its direction from the first real letter in
it, the way a bidirectional editor should: Hebrew lines start at the right edge,
`#set text(…)` and your English paragraphs stay where they were. App Settings has
the switch if you would rather force one direction or the other.

That rule knows Typst rather than just counting letters. Maths, raw blocks,
labels and code are written in Latin whatever language the document is in, so
they are skipped when working out which way a line runs — without that,
`#emph[שלום]` comes out left-to-right, because the first letter in it is the
`e` of `emph`. Where the rule still reads a line differently from the person who
wrote it, `Ctrl+Shift+X` turns that line round by hand, cycling through
right-to-left, left-to-right and back to deciding for itself. That override
lives in the editor and never touches the file — a directional mark before
`= Heading` would stop Typst seeing a heading at all.

Those Latin islands are also fenced off from the reordering itself, so a formula
in a Hebrew sentence stays whole. `$1+1=2$` used to come back as `2$=$1+1`, its
two dollar signs dragged into the middle of the sum; the same happened to
`@labels`, raw spans and `#calls`. Two of them next to each other keep their own
order as well — a reference followed by its label, `@sec:intro <sec:intro>`, or
two short formulas — which is the case where anything short of the real Unicode
isolate gets it wrong. And an English line with one Hebrew word in it
was being turned round in its entirety, `The word שלום here` reading as
`here שלום The word`, because the editor let a syntax-highlighting token decide
the direction of a whole line rather than the other way round.

In the PDF, direction comes from the document's language, and nothing in Hilbert
ever let you set one — every template said `lang: "en"`, so Arabic came out
left-aligned and misordered no matter how it looked while you typed it. Document
Settings now has Language and Text direction alongside font and size. It also
warns when the font you have chosen has no glyphs for the script you have picked,
which is the difference between a PDF that reads properly and one full of boxes.

For the lines no heuristic gets right — a price in a Hebrew sentence, an English
product name in Arabic — Insert → Text Direction wraps a selection in a
directional isolate or drops in a single mark. The marks are real characters that
travel with the file, and a hairline in the margin of the text shows where each
one sits, so a file that reorders itself is a file you can still fix. The editor
used to draw them as a `[U+200F]` box, which replaced the character and so kept
it from having any effect at all; what you see now is what the PDF will do.

Two more places where a line was read as prose when it was not. Under the forced
right-to-left setting, `#set page(paper: "a4")` came out as
`set page(paper: "a4")#`. And a Hebrew string inside a fenced code block or a
display formula turned that line round, because the rule looked at one line at a
time and could not see it was inside a block that started further up.

### Proofreading cannot take the editor with it

Switching proofreading on could kill the app outright, losing whatever was
unsaved. The cause was one line deep in a dependency: Harper's thesaurus is a
compressed blob that asks for a 128 MB decompression window against a 100 MB
limit and gives up by panicking, and the release build was configured to treat
any panic as fatal. The rule that reaches for that thesaurus suggests livelier
synonyms — noise in technical prose, and its output was already being discarded
here — so it is off, and the thesaurus is never unpacked. Panics elsewhere in
the backend now unwind rather than abort, so a bad line of prose costs you one
empty result rather than the editor.

The panel also stops claiming your document reads clean before it has read it.
An empty list meant two different things — nothing found, or nothing checked yet
— and it said "No issues" for both. On a paper of any size the first pass takes
a moment, and for that moment you were being told it was clean.

### The file outline folds

A heading with anything under it now carries a twisty, the way Overleaf's
outline does: shut a section and its subsections go with it, click the title and
you still jump there. Titles show what the heading says rather than what the
compiler needs — a trailing `<label>`, the markers around emphasis and the
dollars around an inline formula are gone from the list. In automatic direction
each entry sits on the side its own script reads from.

### Double-clicking a formula in the PDF finds the formula

A numbered equation says which one it is, and the source can be counted to that
number. It used to be matched by its symbols instead, which in a paper where
every letter of `I_nu = kappa_0 (nu/nu_0)^beta Sigma B_nu (T)` appears on every
page is a coin toss — equation 14 landed six sections away. Repeated prose is
settled the same way, by counting rather than guessing, in both directions.
Double-clicking a word in the editor now shows it in the PDF, matching what the
same gesture already did the other way round.

### Wilson lines, and QCD in the diagram builder

The Feynman builder gains a Wilson line — a zigzag propagator with the direction
arrow a gauge link needs — and nine QCD templates: the three- and four-gluon
vertices, the quark-gluon vertex, quark and gluon self-energies with quark and
ghost loops, gluon emission off an eikonal line, the Wilson loop, and the TMD
gauge-link staple. Insert → Physics grows a QCD group alongside them: the
Lagrangian, the field strength, colour algebra and Casimirs, the Fierz identity,
path-ordered exponentials, the static potential, the running coupling, DGLAP and
factorisation.

### Putting an image exactly where you want it

Place Image's free mode was drawn as a drag and written out as a wrap, so the
picture snapped to a corner instead of staying where it was dropped. Pinned mode
writes the drop point down as it stands, for the margin notes and overlays a
wrap cannot do. Beside it, a paired mode: two images side by side at the same
height, which is the part that matching aspect ratios by hand never quite gets
right.

The plot studio no longer offers a Python mode. A notebook cell already runs the
code and puts the figure in the document, and the second route was only another
place to look for the same thing.

### Notebook plots in SVG, PDF and EPS

Every figure a notebook produced came out as a PNG, whatever you asked for.
`plot(a; fmt = :pdf)` was ignored, and a `savefig("figure.pdf")` of your own was
not even noticed, because the runner only ever looked for `.png` files when it
swept up what a cell had drawn.

App Settings has a Plot format setting now, under Interpreters: PNG, SVG, PDF or
EPS. SVG and PDF keep the figure as vectors, so it stays sharp at any zoom and
prints properly instead of going soft in a printed thesis. Asking for a format in
the code still wins over the setting, whether that is Julia's `fmt = :pdf` or
naming the file yourself.

EPS is there because some journals still demand it. Typst cannot embed EPS, so
those runs write a PDF of each figure as well and the document points at that
one, leaving the EPS in `assets/` for submission. Whether the EPS appears is up
to the plotting backend: matplotlib writes one, and Julia's default GR backend
cannot, in which case you get the PDF and a note saying why.

### The updater says what it is doing

The download is about 16 MB, which is more than a minute on a slow connection,
and until now the app gave no sign of it: you clicked Update now and nothing
appeared to happen, so it looked like the click had been ignored or the app had
hung.

The title bar now counts the download up as it arrives and says when it switches
to installing. If the update fails, which quitting mid-download will do, it says
so instead of leaving you waiting for a restart that was never coming. Nothing is
changed on disk when that happens.

The same slip caused 0.1.20's update prompt to advertise 0.1.17's changes. The
summary the prompt shows was a string kept by hand in the release workflow, and
nobody remembered to edit it. It now comes from the top of this file, so the two
cannot drift apart again.

---

## 0.1.20

Cut and paste work from the mouse. Hilbert can serve a whole project to a browser
over one port. Double-clicking the second of two near-identical formulas finally
takes you to the second one.

### The right-click menu can cut, copy and paste

Monaco's clipboard entries call `document.execCommand`, which a webview will not
run on a page's behalf. Paste was the worst of it. The entry sat there in the
menu and did nothing at all when clicked. On macOS, Cut was worse than useless:
WebKit refused the copy, the delete still ran, and the text was simply gone.

The editor now draws its own menu and moves text through the app to the real
system clipboard. An empty selection still takes the whole line. Several cursors
still cut in one undo step. On Linux the app keeps hold of the X11 selection
instead of handing ownership straight back, which is why a copy used to evaporate
before another window could ask for it.

The file tree does the same three operations, for single files and for whole
folders. Copying a file onto itself is refused rather than attempted, because
`fs::copy(src, src)` is not a harmless no-op everywhere: it can truncate the
source before it starts reading.

### A project you can open in a browser

`hilbert --serve` runs one workspace, its compiler, the PDF preview and the
encrypted relay on a single port. You sign in with a token and the browser gets
an HttpOnly cookie back. The room, its key and the session are all derived from
that token and the workspace, so restarting the server leaves an already-open
browser signed in and does not scatter one document across two rooms. The first
browser to arrive hosts, the rest join, and nobody has to prepare an empty folder
first.

The server's copy is the real one. A visitor's browser does not keep a durable
copy on their own machine, so that server still needs ordinary backups. Set
`ALLOW_CODE_EXECUTION=0` when the people joining should not be running Python or
Julia on your machine.

One thing to know before sharing a LAN address: browsers only expose Web Crypto
on HTTPS or localhost, so a plain `http://<address>` page can sign in, edit and
compile but cannot start the encrypted channel. Put it behind a reverse proxy, or
forward the port over SSH and visit `127.0.0.1`.

### Two similar equations no longer both jump to the first

Typst writes no SyncTeX file, so reverse sync matched the words it could read out
of the rendered PDF. That is no help at all when two integrals differ by one
character. Hilbert now asks the compiler where each equation actually landed on
the page and uses that coordinate, in both directions. It asks once per compile,
and not at all while you are moving around ordinary prose.

### Closing a window shuts down what it started

Every window has its own backend listener and preview watcher, and closing one
used to leave both alive until the whole app exited. Now they go with it. Two
windows on the same project share a single Tinymist, and closing either one does
not kill the language server the other is still using.

Windows also come back where you left them: same size, same position, same
monitor. Wayland does not let an application place itself, so there you get the
size back but not the position. The PDF returns to its page and zoom, the file
tree to its scroll position, and the editor to the line you were on.

SIGINT and SIGTERM now go through the same shutdown path, which matters if you
run Hilbert from a terminal or under systemd.

### Smaller things

- Twenty-eight toolbar buttons can be hidden one at a time or by group. Hiding a
  button does not disable its menu command or its keyboard shortcut.
- If the backend disappears mid-sentence, the unsaved buffer is kept in the
  browser and replayed when it comes back. If the file changed underneath in the
  meantime, both copies are kept and you decide which one wins.
- A LaPreprint-style template with margin notes, ORCID links and a running
  footer. Six templates now ship with the app, and all six compile without a
  single warning.
- Anything that can be recomputed now has a ceiling: inactive editor models, PDF
  word indexes, program output, file previews. Unsaved work is never what gets
  dropped to stay under one.
- On Linux the bundled Typst packages no longer trip over the `._name` files that
  macOS archive tools leave behind, which used to print an error for every
  package at startup.

---

## 0.1.19

The Windows fixes, confirmed on the machine that had the problem. Also five
interface themes, settings that survive a restart, and a whiteboard that stops
arguing with itself about who saved it.

### Editing on Windows no longer gets stuck on "Compiling…"

The compiles were never slow. A user's log showed every one of them finishing in
about 110 ms while the preview sat there — what was failing was the save, and
every compile starts with one.

After writing a file the app read it straight back and remembered the hash of
what it read. That looks like the careful thing to do and is exactly the bug: on
Windows the write lands through a rename, and with a filter driver in the way —
every antivirus is one — the read that follows can still return the previous
contents. The editor then held a hash describing text one keystroke old, its next
save failed its own precondition, and the app announced that the file had
"changed outside Hilbert" about a change it had made itself. From there nothing
could be saved and nothing reached the preview.

It now records what it wrote. The follow-up log from the same user: 83 compiles,
median 120 ms, no stalls, no fallbacks.

### Projects on drives other than C: opened the wrong folder

An absolute path was resolved from a bare `/`, which on Windows throws the drive
away — opening `C:\Users\you\Documents\Hilbert` recorded the workspace as
`\Users\you\Documents\Hilbert`. Windows reads a leading slash as "the current
drive", so this was right by luck for anyone working on C: and quietly wrong for
anyone on D: or a mapped network drive.

### Tinymist installed by winget is found

A running program keeps the environment it was launched with, and the desktop
hands every app the copy it captured at login — so a tinymist installed since
then is on your `PATH` and invisible to the app at the same time. Hilbert now
looks where winget, scoop and chocolatey actually put their shims, and inside
winget's package folder directly.

### Whiteboards save once, and the preview updates

Ctrl+S on a whiteboard wrote the file twice: the drawing, and the editor's own
copy of it, which is only ever the last saved version. Whichever landed second
decided what was on disk, so the next save could fail its precondition — the
"changed outside Hilbert" dialog again — and it could put an older version of the
drawing back. Saving a whiteboard now also rebuilds the document, so the drawing
appears in the PDF straight away.

### Five interface themes

**Ink** (the default), **Paper**, **Sepia** for long low-blue sessions,
**Midnight** for a dark room or an OLED panel, and **High Contrast**. The
sun/moon button in the header cycles them and Settings lists them all. They dress
the whole window now, not just the editor pane; the PDF preview keeps its own
light/dark toggle.

### Settings stay set

Interface theme, editor font size, auto-compile delay, which panels are showing,
the pane sizes, and the interpreter picked for each language. These lived in the
webview's storage, which is keyed to the port the app happens to get — so a
second window or a stale process was enough to reset all of them. They live in a
file next to the session now.

### The app keeps a log

**Help → Copy Diagnostics** puts it on your clipboard along with which Typst and
Tinymist were found and the `PATH` they were found on. On Windows especially a
windowed app has no console to print to, which is why every report there had been
guesswork. It is what found the save bug above.

### Smaller things

- The preview keeps its place when the window or the panes are resized; on a long
  document you stay on the paragraph you were reading.
- A compile that runs long says so instead of showing the same word for longer,
  and gives up rather than spinning forever.
- Disposing an editor no longer surfaces Monaco's cancellation as an error.
- `lodash-es` moved to 4.18.1, clearing GHSA-r5fr-rjxr-66jc.

---

## 0.1.14

More collaboration fixes, and images display again. **If you use collaboration,
please update** — two of these could lose work without showing any sign of it.

### Collaboration no longer stops after you open an image

Opening an image or a PDF closes the text editor and builds a new one when you
come back. The shared session stayed attached to the old one, so from that moment
everything you typed stayed on your own machine. Nothing warned you: the
participant count stayed up, the status still said connected, and your
collaborator simply stopped seeing your work. The session now reattaches to the
editor you are actually typing in.

### Your text is no longer replaced by a second copy of the document

While two people were writing, a file could end up holding the document twice, or
lose a stretch of what one of you had written. When Hilbert reloaded a file from
disk it replaced the whole editor buffer, and during a shared session that
replacement was sent to everyone as a rewrite of the entire file. The file you
have open in a session is now left to the session, which is the only copy that
has everyone's edits in it.

### "File changed outside Hilbert" no longer interrupts a shared session

The prompt appeared at random while two people were typing, offering a choice
between your version and the one on disk. Nothing outside Hilbert had touched the
file: it was Hilbert's own save, and the app had lost track of what it had
written. Saves are now tracked as they happen, and inside a session the merged
document is kept without asking — the prompt was only ever offering to discard
your collaborator's work.

### Images, PDFs and plots display again

Opening an image showed a broken-image icon, and cropping and rotating could not
read the picture. Assets are now loaded the way the rest of the app loads files.
This also covers PDFs opened from the file tree and plots produced by a code run.

### The file tree no longer crawls through folders that are not yours

If another project sat inside the folder you opened, Hilbert read all of it —
every subdirectory, however large. With a big checkout next door the whole app
turned sluggish, down to dragging the divider between panes, and closing the file
tree was the only way to get the speed back. Hilbert now stops at anything that
is a separate project (anything with its own Git, Mercurial or Subversion
folder), at bulk directories such as `__pycache__` and `venv`, and once the tree
is already large. Those folders still appear, and opening one reads it then —
so nothing is hidden from you, it is just no longer read before you ask. The
walk also runs off the request thread now, so a slow folder cannot hold up the
rest of the app. Thanks to @johnblommers for the report and the diagnosis.

### Faster and steadier project transfer

An asset that failed to arrive is retried when someone who has it joins, several
assets transfer at once, and rejoining a folder you already have no longer
re-downloads pictures that have not changed.

---

## 0.1.12

Fixes for live collaboration, including three that could damage files, plus much
faster project transfer. **If you use collaboration, please update.**

### Rejoining a project no longer duplicates your text

Leaving a shared project and rejoining it could end with both people's version of
a file written into that file, one after the other — you would open it and find
the whole document twice. Rejoining keeps your tabs open, so the editor attached
to a file before the session had finished sending it, and both sides then wrote
their copy into the same empty slot. Rejoining is now safe: one version survives
and both people end up looking at the same thing.

### A deleted file no longer wipes the copy you had open

If someone deleted a file while you were away and you rejoined with that file
still open, your editor was blanked and the empty buffer saved over your copy —
even if you then chose to keep it. Your open document now survives, and the file
is shared back as yours. Files you do not have open are unaffected: you are still
shown the list and asked before anything is removed.

### Deleting a folder no longer leaves files behind

Deleting a folder missed any file that had arrived seconds earlier — one a
collaborator had just sent, or one a code run had just produced. Those files
stayed in the session and came back the next time anyone joined, with no way to
delete them again. Deletes, renames and copies now cover everything the session
actually holds.

### Images that failed to arrive can now recover

If the only person holding an image dropped out mid-transfer, that image stayed
missing for the rest of the session and only a rejoin brought it back. Hilbert
now retries automatically when someone joins who can supply it.

### Faster joining

Assets used to transfer strictly one at a time; several now transfer at once, and
text arrives first so the document compiles while images are still coming in.
Rejoining a folder you already have no longer re-downloads images that have not
changed — it checks what is already on your disk first. Joining an asset-heavy
project is several times quicker.

### Slide Studio

The experimental badge is gone from the Slide Studio window.

---

## 0.1.11

Live collaboration on a whole project, plus fixes in Slide Studio and the cetz
canvas.

### Live collaboration (experimental)

Share a whole project — text, images, fonts, whiteboards, and plots your code
generates — with someone else in real time, with no account and no server that
anyone runs for you. Everything is encrypted before it leaves your machine; the
relay only ever sees ciphertext, and each person keeps a real copy on their own
disk and compiles it locally, so the preview you see is your own Typst build of
the real document.

Joining asks where to put the project and creates the folder for you. Leave and
rejoin later and you can pick that same folder again: files the session also has
are brought up to date, files only you have are shared back, and anything deleted
while you were away is **listed and you are asked** before a single file on your
disk is touched.

It is **experimental**: expect the occasional reconnect or a file that lands a few
seconds late, and keep your own backup of anything important.

**Read [docs/COLLABORATION.md](https://github.com/aburousan/hilbert-editor/blob/main/docs/COLLABORATION.md)
before your first session** — it covers hosting, joining, rejoining an earlier
project folder, the three network setups (one router, campus, dedicated relay), and
troubleshooting.

### Slide Studio

Forward and Backward now work on arrows and curves. They were all drawn into one
overlay painted above everything else, so a curve always sat on top of every box
and label no matter how often you pressed the buttons.

Text and maths elements take their own font, suggested from the font files in your
project plus the ones Typst ships with. It applies per element, so one slide can mix
families; leaving it blank keeps the deck default.

Generated decks are also tidier to read: the numbering rules are set once at the top
instead of inside every element, only the pinit helpers actually used are imported,
and coordinates round to a tenth of a point.

### cetz canvas

Bézier curves have draggable control handles — add a Curve, press **Bend**, and pull
the two round handles to shape it. The handles are stored relative to the curve, so a
bent curve keeps its shape when you move or resize it. Inserting a plot from the code
runner no longer leaves a duplicate copy of the image in the project.

---

## 0.1.10

A feature release, plus fixes for things people hit while editing.

### Two projects at once

**File → New Window** opens a second window on another project. It's one running
app — a single icon in the Dock or taskbar — with fully independent windows: each
has its own preview, its own file tree, its own undo history, and remembers its own
project, so a second window never disturbs what the first one reopens next time.
Point a new window at the other project with **File → Open Folder**.

### Code intelligence

With tinymist installed, the Edit menu and the editor's right-click menu now do
go to definition, find references, rename a symbol across the file, quick fixes,
and whole-document formatting (F2) with the bundled typstyle formatter — on top of
the hover docs, completions and live diagnostics that were already there. Each open
window gets its own language server, so two projects don't interfere.

### The preview stays up, and the caret stays put

The last good render is shown from the moment you open a project — even if the very
first build has an error — so the page is never blank with just a wall of errors.
Errors live in a slim strip along the bottom (and the Problems panel); click
**Details / View errors** for the full list, **Back to preview** to return. Typing
while an error is on screen no longer makes the panel or the bottom bar jump around.

Separately, the cursor no longer jumps to another place in the file. When Hilbert
replaced a document's text behind the editor — reloading a file changed on disk, or
writing notebook output back — the caret could snap elsewhere; it now holds its
position through those replacements.

### Files changed outside Hilbert

If Git or another editor changes a file you have open, Hilbert reloads it
automatically. If you had unsaved edits, it shows your version and the version on
disk side by side and lets you choose, instead of silently overwriting either one.
Saving uses the same check, so two windows on the same file can't clobber each other.

### Notebook, export, and smaller things

- Running a notebook no longer discards text you typed while it was running — output
  is spliced into the live document, and it stops safely if the cells changed mid-run.
- The export dialog gained accessible PDF/A archive standards (PDF/A-2a, -3a, -2u, -4)
  and an accessibility preflight that checks the document title, language, and tagging
  before you export.
- An experimental **HTML Preview** (View menu) renders the document through Typst's
  HTML export.
- Right-clicking a file near a window edge no longer pushes its menu off screen — it
  repositions to stay fully visible.

Existing installs from 0.1.3 onwards pick this release up through the auto-updater.

---

## 0.1.9

A hotfix for 0.1.8.

### Ctrl+/ actually comments now

It did nothing at all in 0.1.8, on every platform. Two handlers were listening
for the shortcut: the one added in 0.1.8 and Monaco's own, on an element
containing it. Both ran, so the second toggle undid the first and the line came
back exactly as it was. Only one of them handles it now.

Two more things were wrong with it. The comment syntax was taken from the
editor's language configuration, which only exists for `.typ` here, so the
shortcut was a no-op in a `.py`, `.jl`, `.bib` or `.toml` file; the syntax now
follows the file you are in — `//`, `#`, `%` or `--`. And commenting a block
starts from the shallowest line in it, so an indented block keeps its shape.

### Comment / Uncomment Lines is in the Edit menu and the command palette

It was reachable only by its shortcut before, which is no help when the
shortcut is the thing that isn't working, or when your keyboard puts `/`
somewhere unusual. macOS shows ⌘/ and everywhere else Ctrl+/.

### Panel switches sit beside the panel they hide

The five switches in the status bar were all bunched in the bottom-right
corner, so hiding the file tree meant reaching for the opposite corner from the
tree. The sidebar and editor switches are on the left now and the PDF preview's
switch stays on the right. The View menu still lists all five together.

### The caret keeps its place when a document is reloaded

The editor's text is a controlled value, so whenever the app replaced a
document's contents behind the editor's back the whole file was rewritten in
one edit and the caret was left at the very end. It stays where it was. A file
with nothing remembered about it also opens at the top rather than the bottom —
only the starter template still opens at the end, which is the one place you
want to type after the text rather than into it.

Existing installs from 0.1.3 onwards pick this release up through the
auto-updater.

---

## 0.1.8

Mostly things people reported after 0.1.7.

### The cursor no longer jumps while you are typing

Starting to type could throw the cursor somewhere else in the file, so the
next few characters landed in the wrong place. Hilbert restores the cursor
position from your last session on startup, but it was waiting for the wrong
signal: the editor loads lazily, so the restore arrived too late and then fired
on the next change to the document — which is your first keystroke. It is
applied when the editor opens now, and typing cancels it outright. Coming back
to a tab also returns you to where you left off rather than to the top.

### Choose any Python or Julia, including one Hilbert didn't find

Settings → Interpreters now finds uv and pyenv environments, and the `.venv`
inside the project you have open — which is usually the one you actually want,
since it is the environment the code runs in. Anything else you can point at
yourself: browse to it or paste the path. Hilbert checks the file really is an
interpreter for that language before accepting it, labels it after the project
it belongs to, and remembers it.

Windows in particular got worse than it should have been: only `<env>\python.exe`
was checked, which is where conda puts it, while venv, virtualenv and uv put it
in `Scripts\`. That is why conda environments appeared there and project
`.venv`s did not. Both layouts are checked now. Windows also registers 0-byte
"app execution alias" stubs for python that open the Microsoft Store instead of
running anything; a real installation is preferred over one of those.

### Comment lines with Ctrl+/

⌘/ on macOS. This already existed through Monaco, but its shortcut is bound to
the physical US slash key, so it silently did nothing on AZERTY, QWERTZ and
other layouts where `/` needs a modifier. It now matches the character your
layout actually produces.

### Zoom the preview with the scroll wheel

Hold Ctrl (⌘ on macOS) and scroll over the page, or pinch on a trackpad, and
the preview zooms around the pointer. Alongside that, a bug that could leave
the page sitting off-centre next to a band of empty grey — with Fit unable to
put it back — is fixed. Each zoom level rebuilds the invisible text layer over
every page, and a slow rebuild for an old zoom level could finish last and
stretch the scrollable area. That also means double-clicking a word to jump to
its source is accurate again right after zooming.

### Hide the parts you are not using

A new View menu, and a status bar along the bottom, switch the file tree, file
outline, problems, editor and PDF preview on and off individually. Hide the
editor to read, hide the preview to write. The problem count in the corner
toggles the Problems panel the way an IDE does. Your layout is remembered, and
the editor and the preview cannot both be hidden.

Existing installs from 0.1.3 onwards pick this release up through the
auto-updater.

---

## 0.1.7

A feature release. The project also moved to a single repository — the frontend
and the Rust backend now live together, so building from source is one clone and
one `npm run dev` (see "Run from source" in the README).

### Slide Studio

A visual builder for 16:9 presentation slides. Drag, resize, and double-click-edit
text, equations, images, shapes, arrows, a translucent highlighter, and freehand
curves placed point by point (curves can now carry arrowheads at either end).
It comes with slide templates, undo/redo, copy/paste/duplicate, alignment helpers,
optional grid snapping, and a thumbnail rail you can reorder by dragging. The deck
is stored as ordinary Typst inside your document, so reopening the studio picks it
up for further editing — and while it's open, the equation galleries, Matrix
Studio, Feynman builder, plot tools and the rest drop their output onto the
current slide instead of into the text.

### Zotero citations

If the Zotero desktop app with the Better BibTeX plugin is running, Hilbert talks
to it locally: "Pick & cite" opens Zotero's own picker, and the chosen papers land
in `refs.bib` and are cited at the cursor in one go; "Import entire library"
merges your whole library without duplicates. Citation keys are sanitised to
Typst's legal character set (Better BibTeX can emit `$` inside a key when a title
contains maths, which breaks `@key` references), and keys already broken in
`refs.bib` heal themselves on the next import. If Zotero's main window is closed
— the app keeps running without one — Hilbert now reopens it automatically
instead of failing with a cryptic error.

### The preview recompiles several times faster while you type

The backend keeps one `typst watch` process per project, so a warm recompile
reuses the compiler's incremental state instead of paying process startup and a
full parse every time: roughly 120 ms instead of 500+ ms even for small
documents, and the default auto-compile delay dropped from 1 s to 0.1 s.
Switching projects, changing the main file, or importing fonts swaps the watcher
cleanly, a one-shot compile remains as the fallback, and quitting the app now
reliably shuts down the watcher and the language server instead of leaving them
running.

### Live errors from tinymist, before you compile

With tinymist installed, errors, warnings, and hints appear as squiggles in the
editor and in the Problems panel as you type. App Settings → General shows which
tinymist binary Hilbert found (bundled, environment, managed folder, or PATH),
its version, whether it's running, and a restart button.

### The local API now requires a per-launch token

The backend always listened on 127.0.0.1 only, with Host and Origin checks. On
top of that, every request now needs a random bearer token minted at launch and
handed only to the app's own window, so other local processes can't drive the
API. Scripted/headless use passes a `HILBERT_API_TOKEN` environment variable.

### Smaller things

- Wrapping a selection that cuts an emoji or a combining accent in half no
  longer produces invalid Typst — selections snap to character boundaries
  (the proofreader uses the same logic for its underlines).
- Edit Settings now edits your existing `#set text(...)` rule in place instead
  of stacking a new one on top, and accepts any font name and size.
- Problems panel entries say where they came from (Typst compiler vs tinymist).
- Code execution and compile endpoints are rate-bounded, and optional UI loads
  on first use, trimming startup work.

Existing installs from 0.1.3 onwards pick this release up through the
auto-updater.

---

## 0.1.6

A hotfix for three things people ran into with 0.1.5.

### Undo no longer resurrects the starter template

Reopening the app and pressing Ctrl+Z could replace your document with the
default starter text. The editor was quietly stacking your restored file on
top of the template it seeds new documents with. Fixed — undo now stops at
your own edits. Switching between projects also can't leak one document's
undo history into another anymore.

### The preview stopped flickering

Typing used to blank the preview to white on every recompile before the pages
came back. Pages now refresh in place: the old render stays on screen until
the new one is ready, so nothing flashes. The compile-error bar moved to the
bottom of the preview as well, so it no longer shoves the PDF down when an
error appears mid-edit.

### Export dialog, second pass

PDF version and conformance standard (PDF/A, PDF/UA) are now separate
choices instead of one mixed list. Exporting a project produces a single
`.zip` through the save dialog rather than copying loose files into a folder
— and the writer is built in, so it works the same on Windows. The redundant
"save straight to a folder" path is gone, the fields match the rest of the
UI, and the layout no longer jumps around when you switch formats.

---

## 0.1.5

### Python and Julia notebooks

Write code straight into the document and press Run Notebook. Every code block in the
file runs as one session, so variables carry from cell to cell. Output is written back
underneath each block, plots come back as figures, and the compiled PDF marks each
block with its language logo.

![Python and Julia notebook cells](notebook-python-julia.png)

Saving no longer runs your code. A save typesets the document; only Run Notebook
executes anything.

### Finding things

⌘K opens a command palette covering every menu action, searchable by name.

Help → Features & Help opens a searchable list of what the app can do, where each
thing lives, and its shortcut.

### Export

The export dialog now offers PDF with page ranges, PDF/A archival standards, tagging
and pretty-printing, plus PNG, SVG, HTML, plain `.typ`, or the whole project folder.
It opens your system's save dialog instead of quietly writing to Downloads, remembers
your last format and folder, and can open the file when it is done.

### Editing

Feynman loops take fermion-flow arrows, clockwise or counter-clockwise.

The draw-a-symbol pad now recognises about 45 hand-drawn shapes and is no longer
marked experimental. Enter inserts the top match, 1 to 9 pick another, and Backspace
removes the last stroke.

Spelling and grammar checking (a basic checker: it catches misspellings and common
grammar slips, not subtle style problems). It is off by default; switch it on with the
tick icon in the header.

Data import reads CSV, TSV, and Excel, and will plot the columns you choose.

There is a two-column journal template, and ⌘⇧H inserts a full-width rule.

### Fixes

A failed compile no longer takes over the screen. The last good PDF stays up and the
errors move to their own tab.

The first load no longer shows a compile error before the backend has started.

Idle memory dropped from 173 MB to 12 MB. The spelling and grammar dictionaries cost
around 150 MB and were being preloaded at launch even though the checker is off by
default; they now load the first time you turn it on.

Exporting an SVG now shows the file in Finder rather than opening it, because the app
registered for `.svg` is often a source editor and would show you a wall of XML.

A GitHub personal access token is no longer written into `.git/config` when you push,
and it is stripped from any repository URL the app displays. A push that needs
credentials now fails quickly instead of hanging.

Requires Typst 0.15 or newer.
