(function () {
  "use strict";

  var CHANGELOG_PATH = "Changelog/Changelog.md";
  var changelogLoaded = false;
  var changelogLoading = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function isOpen(modal) {
    return !!modal && modal.style.display !== "none";
  }

  function syncBodyLock() {
    var anyOpen =
      isOpen(byId("changelog-modal")) ||
      isOpen(byId("builds-modal")) ||
      isOpen(byId("modal-box"));
    document.body.classList.toggle("modal-open", anyOpen);
    document.body.style.overflow = anyOpen ? "hidden" : "";
    syncChangelogVisibility();
  }

  function closeNav() {
    var nav = byId("nav-panel");
    var hamburger = byId("hamburger-btn");
    if (nav) nav.classList.remove("open");
    if (hamburger) hamburger.classList.remove("open");
  }

  function isElementRendered(element) {
    if (!element || element.hidden) return false;

    var current = element;
    while (current && current.nodeType === 1) {
      var styles = window.getComputedStyle(current);
      if (styles.display === "none") return false;
      if (styles.visibility === "hidden" || styles.visibility === "collapse") return false;
      current = current.parentElement;
    }

    var rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isHamburgerMenuShown() {
    var navPanel = byId("nav-panel");
    var hamburger = byId("hamburger-btn");
    if (!navPanel || navPanel.hidden || !navPanel.classList.contains("open")) return false;

    var navStyles = window.getComputedStyle(navPanel);
    if (navStyles.display === "none") return false;
    if (navStyles.visibility === "hidden" || navStyles.visibility === "collapse") return false;
    if (hamburger && !isElementRendered(hamburger)) return false;

    return true;
  }

  function syncChangelogVisibility() {
    var changelog = byId("changelog-btn");
    if (!changelog) return;

    var anyModalOpen =
      isOpen(byId("changelog-modal")) ||
      isOpen(byId("builds-modal")) ||
      isOpen(byId("modal-box")) ||
      document.body.classList.contains("modal-open");

    var showChangelog = !isHamburgerMenuShown() && !anyModalOpen;
    var display = showChangelog ? "flex" : "none";
    var ariaHidden = showChangelog ? "false" : "true";

    if (changelog.hidden !== !showChangelog) changelog.hidden = !showChangelog;
    if (
      changelog.style.getPropertyValue("display") !== display ||
      changelog.style.getPropertyPriority("display") !== "important"
    ) {
      changelog.style.setProperty("display", display, "important");
    }
    if (changelog.getAttribute("aria-hidden") !== ariaHidden) {
      changelog.setAttribute("aria-hidden", ariaHidden);
    }
  }

  window.syncChangelogVisibility = syncChangelogVisibility;

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderInlineMarkdown(text) {
    var escaped = escapeHtml(text);
    // simple bold/italic/code/links
    escaped = escaped.replace(/`([^`]+)`/g, "<code>$1</code>");
    escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    escaped = escaped.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    escaped = escaped.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function (_, label, url) {
      var safeUrl = String(url).replace(/"/g, "&quot;");
      return '<a href="' + safeUrl + '" target="_blank" rel="noopener">' + label + "</a>";
    });
    return escaped;
  }

  function parseChangelogMarkdown(md) {
    var lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    var entries = [];
    var current = null;
    var inList = false;

    function ensureEntry() {
      if (!current) {
        current = { version: "Changelog", date: "", items: [], paragraphs: [] };
        entries.push(current);
      }
      return current;
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var trimmed = line.trim();

      if (!trimmed) {
        inList = false;
        continue;
      }

      var h2 = trimmed.match(/^##\s+(.+)$/);
      if (h2) {
        current = { version: h2[1].trim(), date: "", items: [], paragraphs: [] };
        entries.push(current);
        inList = false;
        continue;
      }

      var h1 = trimmed.match(/^#\s+(.+)$/);
      if (h1) {
        // top-level title: ignore as entry title or use as fallback
        if (!entries.length && (!current || (!current.date && !current.items.length))) {
          // skip, modal already has title
        }
        continue;
      }

      // date line like *December 8, 2026* or _2026_
      var dateMatch = trimmed.match(/^\*([^*]+)\*$/) || trimmed.match(/^_([^_]+)_$/);
      if (dateMatch && current && !current.date && current.items.length === 0 && current.paragraphs.length === 0) {
        current.date = dateMatch[1].trim();
        inList = false;
        continue;
      }

      var listMatch = line.match(/^\s*[-*+]\s+(.+)$/);
      if (listMatch) {
        ensureEntry().items.push(listMatch[1].trim());
        inList = true;
        continue;
      }

      // continuation of list item (indented)
      if (inList && /^\s{2,}\S/.test(line) && current && current.items.length) {
        current.items[current.items.length - 1] += " " + trimmed;
        continue;
      }

      // plain paragraph
      ensureEntry().paragraphs.push(trimmed);
      inList = false;
    }

    // drop empty unnamed placeholder
    return entries.filter(function (e) {
      return e.version || e.date || e.items.length || e.paragraphs.length;
    });
  }

  function renderChangelog(entries) {
    var container = byId("changelog-content");
    var status = byId("changelog-status");
    if (!container) return;

    if (!entries || !entries.length) {
      container.innerHTML = '<p class="changelog-loading">No changelog entries yet.</p>';
      if (status) status.textContent = "No entries";
      return;
    }

    var html = "";
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      html += '<div class="changelog-entry">';
      if (entry.version) {
        html += '<div class="changelog-version">' + renderInlineMarkdown(entry.version) + "</div>";
      }
      if (entry.date) {
        html += '<div class="changelog-date">' + renderInlineMarkdown(entry.date) + "</div>";
      }
      if (entry.items.length) {
        html += '<ul class="changelog-items">';
        for (var j = 0; j < entry.items.length; j++) {
          html += "<li>" + renderInlineMarkdown(entry.items[j]) + "</li>";
        }
        html += "</ul>";
      }
      for (var p = 0; p < entry.paragraphs.length; p++) {
        html += '<p class="changelog-paragraph">' + renderInlineMarkdown(entry.paragraphs[p]) + "</p>";
      }
      html += "</div>";
    }

    container.innerHTML = html;
    if (status) {
      var count = entries.length;
      status.textContent = count + (count === 1 ? " entry" : " entries");
    }
  }

  function renderChangelogError(message) {
    var container = byId("changelog-content");
    var status = byId("changelog-status");
    if (container) {
      container.innerHTML =
        "<p><strong>Could not load the changelog.</strong></p>" +
        '<p class="changelog-error-detail">' + escapeHtml(String(message || "Unknown error")) + "</p>" +
        '<p class="changelog-error-detail">Tip: if index.html was opened directly from disk (file://), browsers block reading local files. Run a local server or view the raw file.</p>';
    }
    if (status) status.textContent = "Unavailable";
  }

  function loadChangelog() {
    if (changelogLoaded) return Promise.resolve();
    if (changelogLoading) return changelogLoading;

    var status = byId("changelog-status");
    if (status) status.textContent = "Loading\u2026";

    changelogLoading = fetch(CHANGELOG_PATH, { cache: "no-cache" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(function (md) {
        var entries = parseChangelogMarkdown(md);
        renderChangelog(entries);
        changelogLoaded = true;
      })
      .catch(function (err) {
        renderChangelogError(err && err.message ? err.message : err);
      })
      .finally(function () {
        changelogLoading = null;
      });

    return changelogLoading;
  }

  window.openChangelog = function () {
    var modal = byId("changelog-modal");
    if (!modal) return;
    closeNav();
    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    document.body.style.overflow = "hidden";
    syncChangelogVisibility();
    loadChangelog();
    var closeBtn = modal.querySelector(".builds-modal-close");
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  };

  window.closeChangelog = function () {
    var modal = byId("changelog-modal");
    if (!modal) return;
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
    syncBodyLock();
    var trigger = byId("changelog-btn");
    var hamburger = byId("hamburger-btn");
    var focusTarget = trigger && isElementRendered(trigger) ? trigger : hamburger;
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  };

  function init() {
    var trigger = byId("changelog-btn");
    if (trigger) {
      trigger.addEventListener("click", function (event) {
        event.stopPropagation();
        window.openChangelog();
      });
    }
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && isOpen(byId("changelog-modal"))) {
        window.closeChangelog();
      }
    });

    var hamburger = byId("hamburger-btn");
    var navPanel = byId("nav-panel");

    if (window.MutationObserver) {
      var menuObserver = new MutationObserver(syncChangelogVisibility);
      if (hamburger) {
        menuObserver.observe(hamburger, {
          attributes: true,
          attributeFilter: ["class", "style", "hidden", "aria-hidden"],
        });
      }
      if (navPanel) {
        menuObserver.observe(navPanel, {
          attributes: true,
          attributeFilter: ["class", "style", "hidden", "aria-hidden"],
        });
      }
      if (document.body) {
        var bodyObserver = new MutationObserver(syncChangelogVisibility);
        bodyObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ["class", "hidden"],
        });
      }
    }

    if (window.ResizeObserver && hamburger) {
      var resizeObserver = new ResizeObserver(syncChangelogVisibility);
      resizeObserver.observe(hamburger);
    }

    // Also watch the changelog modal for style changes (open/close) so button hides
    var changelogModal = byId("changelog-modal");
    if (window.MutationObserver && changelogModal) {
      var modalObserver = new MutationObserver(syncChangelogVisibility);
      modalObserver.observe(changelogModal, {
        attributes: true,
        attributeFilter: ["style", "class", "aria-hidden"],
      });
    }

    window.addEventListener("resize", syncChangelogVisibility);
    window.addEventListener("load", syncChangelogVisibility);
    syncChangelogVisibility();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
