/* NJ—001: clockwork, project tuning, and a little test of human timing. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const read = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const write = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  };
  const safeUrl = (value) => {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  };
  const textOnly = (value = "") => {
    const template = document.createElement("template");
    template.innerHTML = value;
    template.content
      .querySelectorAll("script,style")
      .forEach((node) => node.remove());
    return template.content.textContent.trim();
  };
  let allProjects = false;
  let selectedProject = 0;
  function refreshProjects() {
    const cards = [
      ...document.querySelectorAll("#featured-projects .project-row"),
    ];
    cards.forEach((card, index) => {
      card.hidden = index !== selectedProject;
    });
    document
      .querySelectorAll("#project-selector button")
      .forEach((button, index) => {
        button.setAttribute("aria-pressed", String(index === selectedProject));
      });
    const more = $("more-projects");
    more.hidden = !allProjects || !more.children.length;
    const toggle = $("all-projects-toggle");
    toggle.hidden = !more.children.length;
    toggle.setAttribute("aria-expanded", String(allProjects));
    toggle.textContent = allProjects
      ? "Show fewer projects"
      : "Show all projects";
  }
  function buildProjectSelector() {
    const selector = $("project-selector");
    selector.replaceChildren();
    const cards = [
      ...document.querySelectorAll("#featured-projects .project-row"),
    ];
    selectedProject = Math.min(selectedProject, Math.max(0, cards.length - 1));
    cards.forEach((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.projectSelect = index;
      button.setAttribute("aria-controls", card.id);
      const number = document.createElement("span");
      number.textContent = String(index + 1).padStart(2, "0");
      button.append(
        number,
        document.createTextNode(card.querySelector("h3").textContent),
      );
      button.addEventListener("click", () => {
        selectedProject = index;
        refreshProjects();
      });
      button.addEventListener("keydown", (event) => {
        const keys = [
          "ArrowRight",
          "ArrowLeft",
          "ArrowDown",
          "ArrowUp",
          "Home",
          "End",
        ];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const step = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1;
        selectedProject =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? cards.length - 1
              : (index + step + cards.length) % cards.length;
        refreshProjects();
        selector.children[selectedProject].focus();
      });
      selector.append(button);
    });
    selector.hidden = !cards.length;
    refreshProjects();
  }
  window.renderStudioProjects = (works) => {
    const container = $("featured-projects");
    const more = $("more-projects");
    const selectedId =
      container.querySelectorAll(".project-row")[selectedProject]?.dataset.id;
    container.replaceChildren();
    more.replaceChildren();
    const { element } = window.portfolioCMS;
    works
      .filter((work) => work.is_visible !== false)
      .forEach((work, index) => {
        const card = element("article", null, "project-row cms-project");
        card.id = "project-" + (index + 1);
        card.dataset.id = work.id;
        const imageUrl = safeUrl(work.image_url);
        if (imageUrl) {
          const evidence = element("div", null, "project-evidence");
          const image = element("img");
          image.src = imageUrl;
          image.alt = work.title || "Project screenshot";
          image.loading = "lazy";
          const screen = element("a", null, "project-screen");
          screen.href = imageUrl;
          screen.target = "_blank";
          screen.rel = "noopener noreferrer";
          screen.setAttribute(
            "aria-label",
            `View full screenshot of ${work.title || "project"}`,
          );
          screen.append(image);
          evidence.append(screen);
          card.append(evidence);
        } else card.classList.add("without-image");
        const copy = element("div", null, "project-copy");
        copy.append(
          element("p", String(index + 1).padStart(2, "0"), "eyebrow"),
          element("h3", work.title),
          element("p", textOnly(work.description)),
        );
        const links = element("div", null, "project-links");
        [
          [work.live_url, "Open app ↗"],
          [work.repo_url, "View source ↗"],
        ].forEach(([value, label]) => {
          const href = safeUrl(value);
          if (!href) return;
          const link = element("a", label, "project-link action-button");
          link.href = href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          links.append(link);
        });
        copy.append(links);
        card.append(copy);
        (index < 3 ? container : more).append(card);
      });
    if (!container.children.length)
      container.append(
        element("p", "No projects published yet.", "empty-note"),
      );
    const nextIndex = [...container.querySelectorAll(".project-row")].findIndex(
      (card) => card.dataset.id === selectedId,
    );
    selectedProject = Math.max(0, nextIndex);
    buildProjectSelector();
  };

  function init() {
    const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
    let motion = !motionPreference.matches;
    let sound = false;
    let audioContext;
    let lastSecond;
    let handAngle;
    let clockTimeout;
    let gameRunning = false;
    const timeFormat = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    $("year").textContent = new Date().getFullYear();

    function tickSound(winding = false) {
      if (
        !sound ||
        !audioContext ||
        document.hidden ||
        gameRunning ||
        audioContext.state !== "running"
      )
        return;
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(winding ? 750 : 1450, now);
      oscillator.frequency.exponentialRampToValueAtTime(170, now + 0.025);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.04);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    }
    $("sound-toggle").addEventListener("click", async () => {
      if (!sound) {
        try {
          const Audio = window.AudioContext || window.webkitAudioContext;
          if (!Audio) throw new Error("Audio unavailable");
          audioContext ||= new Audio();
          await audioContext.resume();
          sound = true;
        } catch {
          $("sound-toggle").title = "Audio is unavailable in this browser";
          return;
        }
      } else sound = false;
      $("sound-toggle").setAttribute("aria-pressed", String(sound));
      $("sound-toggle").classList.toggle("on", sound);
      $("sound-toggle").querySelector("b").textContent = sound ? "ON" : "OFF";
      tickSound();
    });
    function setMotion(enabled) {
      motion = enabled;
      document.body.classList.toggle("motion-paused", !motion);
      $("motion-toggle").classList.toggle("on", motion);
      $("motion-toggle").setAttribute("aria-pressed", String(motion));
      $("motion-toggle").querySelector("b").textContent = motion ? "ON" : "OFF";
      updateClock(false);
    }
    $("motion-toggle").addEventListener("click", () => setMotion(!motion));
    motionPreference.addEventListener("change", (event) =>
      setMotion(!event.matches),
    );
    function updateClock(audible = true) {
      const now = new Date();
      const localTime = timeFormat.format(now);
      const [hour, minute, second] = localTime.split(":").map(Number);
      $("dial-time").textContent = localTime;
      document
        .querySelector(".clock-face")
        .setAttribute("aria-label", `India Standard Time: ${localTime}`);
      const secondsChanged = lastSecond !== second;
      if (handAngle === undefined) handAngle = second * 6;
      else if (secondsChanged)
        handAngle += ((second - lastSecond + 60) % 60) * 6;
      if (motion || lastSecond === undefined) {
        $("hour-hand").style.transform =
          `rotate(${(hour % 12) * 30 + minute * 0.5 + second / 120}deg)`;
        $("minute-hand").style.transform =
          `rotate(${minute * 6 + second * 0.1}deg)`;
        $("second-hand").style.transform = `rotate(${handAngle}deg)`;
      }
      if (secondsChanged && audible) tickSound();
      lastSecond = second;
    }
    function scheduleClock() {
      clearTimeout(clockTimeout);
      if (document.hidden) return;
      updateClock();
      clockTimeout = setTimeout(scheduleClock, 1000 - (Date.now() % 1000) + 12);
    }
    document.addEventListener("visibilitychange", () => {
      clearTimeout(clockTimeout);
      if (!document.hidden) scheduleClock();
    });
    setMotion(motion);
    scheduleClock();
    $("all-projects-toggle").addEventListener("click", () => {
      allProjects = !allProjects;
      refreshProjects();
    });
    buildProjectSelector();
    document.querySelectorAll(".case-screenshot").forEach((figure) => {
      const link = document.createElement("a");
      link.textContent = "View full screenshot ↗";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.href = figure.querySelector("img").src;
      figure.append(link);
      new MutationObserver(() => {
        link.href = figure.querySelector("img").src;
      }).observe(figure.querySelector("img"), {
        attributes: true,
        attributeFilter: ["src"],
      });
    });

    // The challenge uses monotonic elapsed time, never an accumulated interval count.
    let gameStart = 0;
    let gameFrame;
    let best = Number(read("clockwork-best"));
    if (!read("clockwork-best") || !Number.isFinite(best) || best < 0)
      best = null;
    const game = $("lab");
    const showBest = () => {
      $("game-best").textContent = best === null ? "—" : `±${best.toFixed(2)}s`;
    };
    showBest();
    function finishGame(auto = false) {
      if (!gameRunning) return;
      const elapsed = (performance.now() - gameStart) / 1000;
      gameRunning = false;
      cancelAnimationFrame(gameFrame);
      const difference = elapsed - 10;
      const error = Math.abs(difference);
      const record = best === null || error < best;
      if (record && !auto) {
        best = error;
        write("clockwork-best", String(error));
        showBest();
      }
      $("game-display").textContent = elapsed.toFixed(2).padStart(5, "0");
      $("game-status").textContent = auto
        ? "TIMEOUT"
        : record
          ? "PERSONAL BEST"
          : "RESULT";
      $("game-result").textContent = auto
        ? "30-second limit reached. Start again to retry."
        : `${elapsed.toFixed(2)} seconds — ${error.toFixed(2)}s ${difference < 0 ? "early" : "late"}.`;
      $("game-button").innerHTML = "Try again";
      game.classList.remove("running");
      game.classList.add("finished");
    }
    function drawGame() {
      if (!gameRunning) return;
      const elapsed = (performance.now() - gameStart) / 1000;
      if (elapsed >= 30) {
        finishGame(true);
        return;
      }
      $("game-display").textContent =
        elapsed < 3 ? elapsed.toFixed(2).padStart(5, "0") : "??.??";
      if (elapsed >= 3) $("game-status").textContent = "COUNTING";
      gameFrame = requestAnimationFrame(drawGame);
    }
    $("game-button").addEventListener("click", () => {
      if (gameRunning) {
        finishGame();
        return;
      }
      gameStart = performance.now();
      gameRunning = true;
      game.classList.add("running");
      game.classList.remove("finished");
      $("game-status").textContent = "RUNNING";
      $("game-result").textContent =
        "Count to ten. Press stop when you get there.";
      $("game-instruction").textContent =
        "Stop when you think 10 seconds have passed.";
      $("game-button").innerHTML = "Stop timer";
      drawGame();
    });
    $("game-reset").addEventListener("click", () => {
      gameRunning = false;
      cancelAnimationFrame(gameFrame);
      game.classList.remove("running", "finished");
      $("game-display").innerHTML = "00<span>.</span>00";
      $("game-status").textContent = "STANDBY";
      $("game-result").textContent = "";
      $("game-instruction").textContent = "The display hides after 3 seconds.";
      $("game-button").innerHTML = "Start timer";
    });

    // The legacy certificate viewer keeps its CMS integration and gains keyboard containment.
    const modal = $("image-modal");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Certificate viewer");
    const closeButton = modal.querySelector("button");
    let priorFocus;
    new MutationObserver(() => {
      if (modal.style.display === "flex") {
        priorFocus = document.activeElement;
        closeButton.focus();
      } else if (priorFocus) {
        priorFocus.focus({ preventScroll: true });
        priorFocus = null;
      }
    }).observe(modal, { attributes: true, attributeFilter: ["style"] });
    modal.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        modal.style.display = "none";
        event.preventDefault();
      }
      if (event.key === "Tab") {
        event.preventDefault();
        closeButton.focus();
      }
    });
    window.addEventListener("pagehide", () => {
      clearTimeout(clockTimeout);
      cancelAnimationFrame(gameFrame);
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) {
        scheduleClock();
        if (gameRunning) drawGame();
      }
    });
  }
  // This local script is deferred and runs before optional remote content dependencies.
  if ($("home")) init();
  else document.addEventListener("DOMContentLoaded", init, { once: true });
})();
