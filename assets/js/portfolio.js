document.addEventListener("DOMContentLoaded", () => {
  // Scroll Progress Bar
  const scrollProgress = document.getElementById("scroll-progress");
  window.addEventListener("scroll", () => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const scrollHeight =
      document.documentElement.scrollHeight -
      document.documentElement.clientHeight;
    const scrollPercentage =
      scrollHeight > 0 ? (scrollTop / scrollHeight) * 100 : 0;
    if (scrollProgress) scrollProgress.style.width = `${scrollPercentage}%`;
  });

  const timestamp = new Date().getTime(); // Keep timestamp accessible
  const hasFinePointer = window.matchMedia(
    "(hover: hover) and (pointer: fine)",
  ).matches;
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  const isSmallScreen = () => window.innerWidth < 768;
  const favicon = document.getElementById("favicon-link");
  const headerLogo = document.getElementById("header-logo"); // Get logo element

  // --- START: GIF Cache Bust (Favicon Only Now) ---
  if (favicon) {
    // UPDATED PATH
    favicon.href = "assets/images/branding/logo.png?" + timestamp;
  }
  // --- END: GIF Cache Bust ---

  const aura = document.getElementById("cursor-aura");
  if (aura && hasFinePointer) {
    document.addEventListener("mousemove", (e) => {
      requestAnimationFrame(() => {
        aura.style.left = `${e.clientX}px`;
        aura.style.top = `${e.clientY}px`;
      });
    });
    document.addEventListener("mousedown", () => {
      aura.style.transform = "translate(-50%, -50%) scale(0.9)";
    });
    document.addEventListener("mouseup", () => {
      aura.style.transform = "translate(-50%, -50%) scale(1)";
    });
  }

  const themeToggleBtn = document.getElementById("theme-toggle");
  const docElement = document.documentElement;

  // --- START: MATRIX RAIN EFFECT ---
  let matrixInterval;
  let matrixCanvas;
  let matrixResizeHandler;

  function startMatrixRain() {
    if (matrixCanvas || prefersReducedMotion) return;
    matrixCanvas = document.createElement("canvas");
    matrixCanvas.id = "matrix-canvas";
    matrixCanvas.className =
      "fixed inset-0 -z-10 w-full h-full pointer-events-none opacity-80";
    document.body.appendChild(matrixCanvas);

    const ctx = matrixCanvas.getContext("2d");
    const resizeMatrix = () => {
      matrixCanvas.width = window.innerWidth;
      matrixCanvas.height = window.innerHeight;
    };
    matrixResizeHandler = resizeMatrix;
    resizeMatrix();
    window.addEventListener("resize", matrixResizeHandler);

    const codes =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$+-*/=%""\'#&_(),.;:?!\\|{}<>[]^~f';
    const fontSize = 16;
    let columns = Math.floor(matrixCanvas.width / fontSize);
    let drops = [];
    for (let x = 0; x < columns; x++) drops[x] = Math.random() * -100; // Start at different heights

    matrixInterval = setInterval(() => {
      ctx.fillStyle = "rgba(0, 0, 0, 0.05)";
      ctx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);
      ctx.fillStyle = "#0F0";
      ctx.font = fontSize + "px monospace";
      for (let i = 0; i < drops.length; i++) {
        const text = codes.charAt(Math.floor(Math.random() * codes.length));
        ctx.fillText(text, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > matrixCanvas.height && Math.random() > 0.975)
          drops[i] = 0;
        drops[i]++;
      }
    }, 33);
  }

  function stopMatrixRain() {
    if (matrixInterval) clearInterval(matrixInterval);
    if (matrixCanvas) matrixCanvas.remove();
    matrixCanvas = null;
    matrixInterval = null;
    if (matrixResizeHandler) {
      window.removeEventListener("resize", matrixResizeHandler);
      matrixResizeHandler = null;
    }
  }
  // --- END: MATRIX RAIN EFFECT ---

  // --- START: KONAMI CODE VARIABLES (Moved Up) ---
  let konamiCode = [
    "arrowup",
    "arrowup",
    "arrowdown",
    "arrowdown",
    "arrowleft",
    "arrowright",
    "arrowleft",
    "arrowright",
    "b",
    "a",
  ];
  let konamiIndex = 0;
  // --- END: KONAMI CODE VARIABLES ---

  function showMessageBox(message) {
    // Defined showMessageBox early
    const existingBox = document.querySelector(".message-box");
    if (existingBox) existingBox.remove();
    const messageBox = document.createElement("div");
    messageBox.className = "message-box";
    messageBox.textContent = message;
    document.body.appendChild(messageBox);
    setTimeout(() => messageBox.remove(), 3500);
  }

  const improveSummaryContent = (rawHtml = "") => {
    const template = document.createElement("template");
    template.innerHTML = rawHtml;
    template.content
      .querySelectorAll("script, style")
      .forEach((node) => node.remove());
    template.content
      .querySelectorAll("p, br")
      .forEach((node) => node.append(" "));
    return template.content.textContent.replace(/\s+/g, " ").trim();
  };

  const applyTheme = (theme) => {
    // --- Check if Matrix Mode is active ---
    if (docElement.classList.contains("matrix-mode")) {
      showMessageBox("No turning back now... (Exit Matrix Mode first)");
      return; // Stop execution if in Matrix Mode
    }
    // --- End Check ---

    docElement.classList.toggle("dark", theme === "dark");
    docElement.classList.toggle("light", theme !== "dark");
    const themeLabel = themeToggleBtn.querySelector(".theme-label");
    if (themeLabel)
      themeLabel.textContent = theme === "dark" ? "Light mode" : "Dark mode";
    themeToggleBtn.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
    );

    // Update Header Logo Based on Theme
    if (headerLogo) {
      const currentTimestamp = new Date().getTime();
      if (theme === "dark") {
        headerLogo.src =
          "assets/images/branding/white_logo_nobg.gif?" + currentTimestamp;
      } else {
        headerLogo.src =
          "assets/images/branding/black_logo_nobg.gif?" + currentTimestamp;
      }
    }

    const ghChart = document.getElementById("github-chart");
    if (ghChart) {
      ghChart.src =
        theme === "dark"
          ? "https://ghchart.rshah.org/a3b18a/Naveen-Jayaraj"
          : "https://ghchart.rshah.org/0f172a/Naveen-Jayaraj";
    }
  };

  const savedTheme = localStorage.getItem("clockwork-theme") || "light";
  applyTheme(savedTheme); // Sets initial theme and logo

  themeToggleBtn.addEventListener("click", () => {
    // --- Check if Matrix Mode is active ---
    if (docElement.classList.contains("matrix-mode")) {
      showMessageBox("The Matrix has you... (Exit Matrix Mode first)");
      return; // Stop if in Matrix Mode
    }
    // --- End Check ---
    const newTheme = docElement.classList.contains("dark") ? "light" : "dark";
    localStorage.setItem("clockwork-theme", newTheme);
    applyTheme(newTheme); // Updates theme and potentially logo
  });

  const terminalDialog = document.getElementById("terminal");
  const terminalShortcut = document.getElementById("terminal-shortcut");
  let terminalInitialized = false;
  let returnFocus;
  function openTerminal() {
    if (terminalDialog.open) return;
    returnFocus = document.activeElement;
    terminalDialog.showModal();
    document.body.classList.add("terminal-open");
    if (!terminalInitialized) {
      showWelcomeMessage();
      terminalInitialized = true;
    }
    document.getElementById("terminal-input").focus();
  }
  function closeTerminal() {
    terminalDialog.close();
  }
  terminalDialog.addEventListener("close", () => {
    document.body.classList.remove("terminal-open");
    if (isEffectActive) endEffect("Animation");
    returnFocus?.focus({ preventScroll: true });
    if (location.hash === "#terminal")
      history.replaceState(null, "", location.pathname + location.search);
  });
  terminalShortcut.addEventListener("click", openTerminal);
  document
    .querySelectorAll("[data-open-terminal]")
    .forEach((button) => button.addEventListener("click", openTerminal));
  terminalDialog
    .querySelector(".terminal-close")
    .addEventListener("click", closeTerminal);
  terminalDialog.addEventListener("click", (event) => {
    if (event.target === terminalDialog) closeTerminal();
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      terminalDialog.open ? closeTerminal() : openTerminal();
    }
  });
  const handleHashChange = () => {
    if (location.hash === "#terminal") openTerminal();
    else if (terminalDialog.open) closeTerminal();
  };
  window.addEventListener("hashchange", handleHashChange);
  // Defer until terminal command handlers and welcome content are initialized.
  setTimeout(handleHashChange, 0);

  // Global Reveal Observer Engine
  const initRevealObserver = () => {
    const reveals = document.querySelectorAll(".reveal:not(.reveal-active)");
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("reveal-active");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -50px 0px" },
    );
    reveals.forEach((r) => observer.observe(r));
  };
  initRevealObserver(); // Run for statics on load

  const supabase = window.portfolioCMS.client;
  window.dynamicCommandsCache = {};
  if (supabase)
    supabase
      .from("portfolio_terminal_commands")
      .select("*")
      .then(({ data }) => {
        data?.forEach((item) => {
          window.dynamicCommandsCache[item.command] = item.response;
        });
      });

  const imageModal = document.getElementById("image-modal");
  const modalImage = document.getElementById("modal-image");
  window.showModal = (imageUrl) => {
    modalImage.src = imageUrl;
    imageModal.style.display = "flex";
  };
  // showMessageBox moved up before applyTheme

  // --- START: KONAMI CODE LISTENER (Modified) ---
  document.addEventListener("keydown", (e) => {
    const lowerKey = e.key.toLowerCase();

    // Only listen if not in terminal or contact form
    if (
      document.activeElement.tagName === "INPUT" ||
      document.activeElement.tagName === "TEXTAREA"
    ) {
      return;
    }

    const requiredKey = konamiCode[konamiIndex];

    if (lowerKey === requiredKey) {
      konamiIndex++;
      if (konamiIndex === konamiCode.length) {
        const willBeMatrix = !docElement.classList.contains("matrix-mode"); // Check state *before* toggling
        docElement.classList.toggle("matrix-mode");
        showMessageBox(
          willBeMatrix
            ? "Welcome to the Matrix."
            : "Returning to the construct...",
        );

        if (willBeMatrix) {
          docElement.classList.add("dark");
          docElement.classList.remove("light");
          if (window.vantaEffect) {
            window.vantaEffect.destroy();
            window.vantaEffect = null;
          }
          document.getElementById("vanta-bg").style.background = "#000";
          startMatrixRain();
          if (headerLogo)
            headerLogo.src =
              "assets/images/branding/matrix_logo_nobg.gif?" +
              new Date().getTime();
        } else {
          stopMatrixRain();
          document.getElementById("vanta-bg").style.background = "";
          applyTheme(localStorage.getItem("clockwork-theme") || "light");
        }
        konamiIndex = 0;
      }
    } else {
      // Reset if wrong key, unless it's the first key again
      konamiIndex = lowerKey === konamiCode[0] ? 1 : 0;
    }
  });
  // --- END: KONAMI CODE LISTENER ---

  const terminalOutput = document.getElementById("terminal-output");
  const terminalInput = document.getElementById("terminal-input");
  const terminalInputLine = document.getElementById("terminal-input-line");
  const terminalBody = document.getElementById("terminal-body");

  let commandHistory = [];
  let historyIndex = -1;

  let isEffectActive = false;
  let gameLoop;
  let gameKeyListener;

  const baseTerminalCommands = [
    "help",
    "about",
    "socials",
    "resume",
    "projects",
    "blog",
    "admin",
    "skills",
    "contact",
    "theme",
    "repo",
    "donut",
    "matrix",
    "whoami",
    "echo",
    "clear",
    "exit",
    "logout",
    "su",
    "sudo",
  ];
  const getTerminalCommands = () => {
    const dynamicCommands = window.dynamicCommandsCache
      ? Object.keys(window.dynamicCommandsCache)
      : [];
    return [...new Set([...baseTerminalCommands, ...dynamicCommands])].sort();
  };
  const printToTerminal = (html, styleClass = "terminal-output-text") => {
    const line = document.createElement("div");
    line.className = `terminal-line ${styleClass}`;
    line.innerHTML = html;
    terminalOutput.appendChild(line);
    terminalBody.scrollTop = terminalBody.scrollHeight;
  };
  const escapeText = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (character) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[character],
    );
  const getTerminalPromptHTML = () =>
    `<span class="text-blue-600 dark:text-blue-400 mr-2 font-bold whitespace-nowrap transition-colors duration-300">guest@portfolio:~$</span>`;

  const printCommand = (command) => {
    printToTerminal(
      `${getTerminalPromptHTML()} <span class="terminal-command-input">${command ? escapeText(command) : "&nbsp;"}</span>`,
      "terminal-command-line",
    );
  };

  const completeTerminalInput = () => {
    const rawValue = terminalInput.value;
    const trimmedStart = rawValue.trimStart();
    const leadingSpace = rawValue.slice(
      0,
      rawValue.length - trimmedStart.length,
    );
    const [partialCommand = "", ...rest] = trimmedStart.split(/\s+/);

    if (rest.length > 0) return;

    const normalizedPartial = partialCommand.toLowerCase();
    const matches = getTerminalCommands().filter((command) =>
      command.startsWith(normalizedPartial),
    );

    if (matches.length === 0) {
      printToTerminal(
        `No command starts with <span class="terminal-inline-code">${escapeText(partialCommand || "(empty)")}</span>.`,
        "terminal-output-muted",
      );
      return;
    }

    if (matches.length === 1) {
      terminalInput.value = `${leadingSpace}${matches[0]} `;
      return;
    }

    const commonPrefix = matches.reduce((prefix, command) => {
      let i = 0;
      while (
        i < prefix.length &&
        i < command.length &&
        prefix[i] === command[i]
      )
        i++;
      return prefix.slice(0, i);
    });

    if (commonPrefix.length > normalizedPartial.length) {
      terminalInput.value = `${leadingSpace}${commonPrefix}`;
    }

    printToTerminal(
      `<span class="terminal-output-label">autocomplete</span><div class="terminal-suggestion-grid">${matches.map((command) => `<span>${command}</span>`).join("")}</div>`,
      "terminal-output-muted",
    );
  };

  const executeCommand = async (cmd) => {
    const parts = cmd.trim().split(" ");
    const command = parts[0].toLowerCase();
    const args = parts.slice(1);

    if (command === "exit" || command === "logout") {
      closeTerminal();
      return;
    }
    if (
      command === "admin" ||
      ((command === "su" || command === "sudo") && args[0] === "admin")
    ) {
      window.location.assign("admin.html");
      return;
    }

    if (
      window.dynamicCommandsCache &&
      window.dynamicCommandsCache[command] &&
      command !== "exit" &&
      command !== "su"
    ) {
      printToTerminal(window.dynamicCommandsCache[command]);
      return;
    }

    switch (command) {
      case "help":
        let helpText = `<strong class="text-primary">Available Commands:</strong><div class="grid grid-cols-[100px_auto] gap-x-4 mt-2">
                            <span class="terminal-help-command">help</span><span class="terminal-help-description">Show this list of commands.</span>
                            <span class="terminal-help-command">about</span><span class="terminal-help-description">Display my professional summary.</span>
                            <span class="terminal-help-command">socials</span><span class="terminal-help-description">Display my social media links.</span>
                            <span class="terminal-help-command">resume</span><span class="terminal-help-description">Open my resume in a new tab.</span>
                            <span class="terminal-help-command">projects</span><span class="terminal-help-description">Navigate to the 'Works' section.</span>
                            <span class="terminal-help-command">admin</span><span class="terminal-help-description">Open portfolio settings.</span>
                            <span class="terminal-help-command">blog</span><span class="terminal-help-description">Go to the blog section.</span>
                            <span class="terminal-help-command">skills</span><span class="terminal-help-description">Show a list of my technical skills.</span>
                            <span class="terminal-help-command">contact</span><span class="terminal-help-description">Display my contact email.</span>
                            <span class="terminal-help-command">theme</span><span class="terminal-help-description">Change theme. Usage: theme [light|dark]</span>
                            <span class="terminal-help-command">repo</span><span class="terminal-help-description">Opens the portfolio's GitHub repository.</span>
                            <span class="terminal-help-command">donut</span><span class="terminal-help-description">Render an ASCII 3D donut.</span>
                            <span class="terminal-help-command">matrix</span><span class="terminal-help-description">Toggle Matrix mode.</span>
                            <span class="terminal-help-command">whoami</span><span class="terminal-help-description">Print user identity stream.</span>
                            <span class="terminal-help-command">echo</span><span class="terminal-help-description">Print string to terminal.</span>
                            <span class="terminal-help-command">clear</span><span class="terminal-help-description">Clear the terminal screen.</span>
                            <span class="terminal-help-command">exit</span><span class="terminal-help-description">Close the terminal.</span></div>`;

        printToTerminal(helpText);
        break;
      case "about":
        printToTerminal(
          document.querySelector("#about .leading-relaxed").textContent.trim(),
        );
        break;
      case "blog":
        document.getElementById("blog").open = true;
        closeTerminal();
        window.location.hash = "blog";
        document.getElementById("blog").scrollIntoView({
          behavior: prefersReducedMotion ? "instant" : "smooth",
        });
        break;
      case "socials":
        const socialsText = `
                        <strong class="text-primary">Connect with me:</strong>
                        <div class="mt-2" style="line-height: 1.8;">
                            <div>
                                <a href="https://github.com/Naveen-Jayaraj" target="_blank" rel="noopener noreferrer" class="terminal-help-command underline">GitHub</a>
                                <span class="terminal-help-description"> - github.com/Naveen-Jayaraj</span>
                            </div>
                            <div>
                                <a href="https://www.linkedin.com/in/naveen-jayaraj" target="_blank" rel="noopener noreferrer" class="terminal-help-command underline">LinkedIn</a>
                                <span class="terminal-help-description"> - linkedin.com/in/naveen-jayaraj</span>
                            </div>
                        </div>
                    `;
        printToTerminal(socialsText);
        break;
      case "resume":
        printToTerminal("Opening resume in a new tab...");
        window.open("resume.pdf", "_blank");
        break;
      case "projects":
        printToTerminal("Navigating to the 'Works' section...");
        closeTerminal();
        window.location.hash = "works";
        document.getElementById("works").scrollIntoView({
          behavior: prefersReducedMotion ? "instant" : "smooth",
        });
        break;
      case "skills":
        let skillsOutput =
          '<strong class="text-primary">Technical Skills:</strong><div class="mt-1">';
        const visibleSkills = window.portfolioSkills.current.filter(
          (skill) => skill.is_visible,
        );
        skillsOutput += visibleSkills.length
          ? visibleSkills
              .map((skill) => `<div>${escapeText(skill.name)}</div>`)
              .join("")
          : "<p>No skills published yet.</p>";
        printToTerminal(skillsOutput + "</div>");
        break;
      case "contact":
        printToTerminal(
          `You can reach me at: <a href="mailto:naveenpainthouse@gmail.com" class="text-link underline">naveenpainthouse@gmail.com</a>`,
        );
        break;
      case "theme":
        // --- Check if Matrix Mode is active ---
        if (docElement.classList.contains("matrix-mode")) {
          printToTerminal(
            "Cannot change theme while in Matrix Mode.",
            "terminal-output-error",
          );
          break; // Stop command execution
        }
        // --- End Check ---
        if (args.length === 1 && (args[0] === "light" || args[0] === "dark")) {
          applyTheme(args[0]); // applyTheme handles logo change
          localStorage.setItem("clockwork-theme", args[0]);
          printToTerminal(`Theme changed to ${args[0]}.`);
        } else {
          printToTerminal(`Usage: theme [light|dark]`, "terminal-output-error");
        }
        break;
      case "repo":
        printToTerminal("Opening repository in a new tab...");
        window.open(
          "https://github.com/Naveen-Jayaraj/Portfolio_Website",
          "_blank",
        );
        break;
      case "donut":
        startDonutEffect();
        break;
      case "matrix": // Terminal command to toggle matrix mode
        const willBeMatrixCmd = !docElement.classList.contains("matrix-mode");
        docElement.classList.toggle("matrix-mode");
        printToTerminal(
          `Matrix mode ${willBeMatrixCmd ? "activated" : "deactivated"}.`,
        );
        if (willBeMatrixCmd) {
          docElement.classList.add("dark");
          docElement.classList.remove("light");
          if (window.vantaEffect) {
            window.vantaEffect.destroy();
            window.vantaEffect = null;
          }
          document.getElementById("vanta-bg").style.background = "#000";
          startMatrixRain();
          if (headerLogo)
            headerLogo.src =
              "assets/images/branding/matrix_logo_nobg.gif?" +
              new Date().getTime();
        } else {
          stopMatrixRain();
          document.getElementById("vanta-bg").style.background = "";
          applyTheme(localStorage.getItem("clockwork-theme") || "light");
        }
        break;
      case "whoami":
        printToTerminal("Portfolio visitor. Use admin to open settings.");
        break;
      case "echo":
        printToTerminal(escapeText(args.join(" ")));
        break;
      case "clear":
        terminalOutput.innerHTML = "";
        break;
      case "":
        break;
      default:
        printToTerminal(
          "Unknown command: " +
            escapeText(command) +
            ". Type help to list commands.",
          "terminal-output-error",
        );
        break;
    }
  };

  const endEffect = (effectName) => {
    clearInterval(gameLoop);
    window.removeEventListener("keydown", gameKeyListener);
    isEffectActive = false;
    terminalInputLine.style.display = "flex";
    printToTerminal(
      `\n<strong class="text-primary">${effectName} stopped.</strong>`,
    );
    terminalInput.focus();
  };

  const startDonutEffect = () => {
    isEffectActive = true;
    terminalInputLine.style.display = "none";
    terminalOutput.innerHTML = ""; // Clear everything

    const instruction = document.createElement("div");
    instruction.className = "terminal-output-text";
    instruction.textContent = 'Rendering 3D Donut... Press "q" to quit.';
    terminalOutput.appendChild(instruction);

    const preEl = document.createElement("pre");
    preEl.className = "terminal-output-text";
    preEl.style.lineHeight = "1.2";
    preEl.style.fontSize = "12px"; // Make it a bit smaller to fit
    terminalOutput.appendChild(preEl);

    let A = 0,
      B = 0;

    gameKeyListener = (e) => {
      e.preventDefault();
      if (e.key === "q") endEffect("Donut");
    };
    window.addEventListener("keydown", gameKeyListener);

    gameLoop = setInterval(() => {
      let b = []; // buffer
      let z = []; // z-buffer
      A += 0.05;
      B += 0.07;
      let cA = Math.cos(A),
        sA = Math.sin(A),
        cB = Math.cos(B),
        sB = Math.sin(B);

      // Adjusted screen size for typical terminal
      const screenHeight = 22;
      const screenWidth = 80;

      for (let k = 0; k < screenWidth * screenHeight; k++) {
        b[k] = k % screenWidth == screenWidth - 1 ? "\n" : " ";
        z[k] = 0;
      }

      for (let j = 0; j < 6.28; j += 0.07) {
        // j = theta
        let ct = Math.cos(j),
          st = Math.sin(j);
        for (let i = 0; i < 6.28; i += 0.02) {
          // i = phi
          let sp = Math.sin(i),
            cp = Math.cos(i),
            h = ct + 2, // R1 + R2*cos(theta)
            D = 1 / (sp * h * sA + st * cA + 5), // 1 / (K2 + z)
            t = sp * h * cA - st * sA; // z'

          let x = Math.floor(screenWidth / 2 + 30 * D * (cp * h * cB - t * sB));
          let y = Math.floor(
            screenHeight / 2 + 15 * D * (cp * h * sB + t * cB),
          );

          let o = x + screenWidth * y;
          let N = Math.floor(
            8 *
              ((st * sA - sp * ct * cA) * cB -
                sp * ct * sA -
                st * cA -
                cp * ct * sB),
          );

          if (
            y < screenHeight &&
            y >= 0 &&
            x >= 0 &&
            x < screenWidth - 1 &&
            D > z[o]
          ) {
            z[o] = D;
            b[o] = ".,-~:;=!*#$@"[N > 0 ? N : 0];
          }
        }
      }
      preEl.innerHTML = b.join("");
      terminalBody.scrollTop = terminalBody.scrollHeight;
    }, 50);
  };

  const showWelcomeMessage = () => {
    const welcome = `Type <span class="terminal-output-command">help</span> to list commands.
Tab to autocomplete · ↑ ↓ for history · Esc to close.
`;
    printToTerminal(welcome);
  };

  terminalInput.addEventListener("keydown", (e) => {
    if (
      ![
        "Enter",
        "Backspace",
        "Shift",
        "Control",
        "Alt",
        "ArrowUp",
        "ArrowDown",
        "Escape",
        "Tab",
      ].includes(e.key)
    ) {
      playKeystrokeSound();
    }

    if (e.key === "Tab" && !isEffectActive) {
      e.preventDefault();
      completeTerminalInput();
      return;
    }

    if (e.key === "Enter" && !isEffectActive) {
      e.preventDefault();
      const command = terminalInput.value.trim();
      printCommand(command);

      if (command) {
        commandHistory.push(command);
        historyIndex = commandHistory.length;
      }

      executeCommand(command);
      terminalInput.value = "";
    } else if (e.key === "ArrowUp") {
      if (historyIndex > 0) {
        historyIndex--;
        terminalInput.value = commandHistory[historyIndex];
      }
      e.preventDefault();
    } else if (e.key === "ArrowDown") {
      if (historyIndex < commandHistory.length - 1) {
        historyIndex++;
        terminalInput.value = commandHistory[historyIndex];
      } else if (historyIndex === commandHistory.length - 1) {
        historyIndex++;
        terminalInput.value = "";
      }
    }
  });

  const form = document.getElementById("contact-form");
  const formStatus = document.getElementById("form-status");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    formStatus.textContent = "Sending...";
    formStatus.style.color = "";
    formStatus.className = "pt-2 text-center font-semibold text-primary";
    const submitButton = form.querySelector("button[type=submit]");
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    const data = new FormData(event.target);
    try {
      const response = await fetch(event.target.action, {
        method: form.method,
        body: data,
        headers: { Accept: "application/json" },
      });
      if (response.ok) {
        formStatus.textContent = "Message sent successfully!";
        formStatus.style.color =
          "var(--text-accent)"; /* Changed success color */
        form.reset();
      } else {
        const errorData = await response.json();
        formStatus.textContent =
          errorData.errors?.map((e) => e.message).join(", ") ||
          "Oops! There was a problem.";
        formStatus.style.color = "#c94c4c"; /* Changed error color */
      }
    } catch (error) {
      formStatus.textContent = "Oops! A network error occurred.";
      formStatus.style.color = "#c94c4c"; /* Changed error color */
      console.error("Form submission error:", error);
    }
    submitButton.disabled = false;
  });
});
