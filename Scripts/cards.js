/* ============================================================
   Loads cards stored in Supabase and renders them on index.html.
   Cards are inserted before the "social media" card, so the
   hardcoded cards keep their order and no CSS changes are needed.

   Reads public (published) rows only, using the anon key.
   ============================================================ */
(function () {
  "use strict";

  var cfg = window.CARDS_CONFIG || {};
  var grid = document.querySelector(".project-grid");
  var url = String(cfg.supabaseUrl || "");
  var key = String(cfg.supabaseAnonKey || "");

  if (!grid) return;
  if (!url || !key) return;
  if (url.indexOf("YOUR-PROJECT") !== -1 || key.indexOf("PASTE") !== -1) {
    console.info("[cards] cards-config.js is not filled in yet; skipping Supabase cards.");
    return;
  }

  var table = cfg.table || "cards";
  var baseUrl = url.replace(/\/+$/, "");

  function supabaseFetch(path) {
    return fetch(baseUrl + path, {
      headers: { apikey: key, Authorization: "Bearer " + key }
    }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    });
  }

  supabaseFetch(
      "/rest/v1/" + encodeURIComponent(table) +
        "?select=id,title,body,link_url,link_label,sort_order,created_at" +
        "&published=eq.true" +
        "&order=sort_order.asc,created_at.desc"
    )
    .then(function (rows) {
      if (!Array.isArray(rows) || !rows.length) return Promise.resolve();

      var ids = rows.map(function (r) { return String(r.id || "").replace(/^.*?[-:]/, ""); }).filter(Boolean);
      if (!ids.length) return Promise.resolve(rows);

      return supabaseFetch(
          "/rest/v1/" + encodeURIComponent(table) +
            "?select=id,images" +
            "&id=in.(" + ids.join(",") + ")"
        )
        .then(function (imgRows) {
          var byId = {};
          Array.prototype.forEach.call(imgRows, function (r) {
            byId[String(r.id || "").replace(/^.*?[-:]/, "")] = (
              r.images && Array.isArray(r.images) ? r.images.filter(isImageUrl) : []
            );
          });
          rows.forEach(function (row) {
            var rid = String(row.id || "").replace(/^.*?[-:]/, "");
            if (byId[rid]) row.images = byId[rid];
          });
          return rows;
        });
    })
    .then(function (cards) {
      if (!Array.isArray(cards) || !cards.length) return;

      var social = document.getElementById("social-media");
      var anchor = social && social.parentNode;
      if (!anchor || anchor.parentNode !== grid) anchor = null;

      cards.forEach(function (card) {
        var node = renderCard(card);
        if (anchor) grid.insertBefore(node, anchor);
        else grid.appendChild(node);
      });
    })
    .catch(function (err) {
      console.warn("[cards] Could not load cards from Supabase:", err);
    });

  function renderCard(card) {
    var wrap = document.createElement("div");
    wrap.className = "win7";

    var section = document.createElement("section");
    section.className = "card wide-card window";
    section.id = "card-" + String(card.id || "").replace(/[^a-zA-Z0-9_-]/g, "");

    var body = document.createElement("div");
    body.className = "window-body has-space";

    var title = document.createElement("h2");
    title.className = "section-title";
    title.textContent = card.title || "Untitled";
    body.appendChild(title);

    String(card.body || "")
      .split(/\n\s*\n/)
      .forEach(function (chunk) {
        var text = chunk.trim();
        if (!text) return;
        var p = document.createElement("p");
        p.className = "about-bio";
        p.textContent = text;
        body.appendChild(p);
      });

    var images = Array.isArray(card.images) ? card.images.filter(isImageUrl) : [];
    if (images.length) body.appendChild(renderGallery(images, card.title));

    if (isHttpUrl(card.link_url)) {
      var row = document.createElement("div");
      row.className = "windows-iso-buttons";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "win-iso-btn win-iso-btn-primary";
      btn.textContent = card.link_label || "Open link";
      btn.addEventListener("click", function () {
        window.open(card.link_url, "_blank", "noopener");
      });
      row.appendChild(btn);
      body.appendChild(row);
    }

    section.appendChild(body);
    wrap.appendChild(section);
    return wrap;
  }

  function renderGallery(images, cardTitle) {
    var gallery = document.createElement("div");
    gallery.className = "image-gallery-enhanced";
    var captions = images.map(function (_, i) {
      return (cardTitle || "Card") + " — image " + (i + 1);
    });

    images.forEach(function (src, index) {
      var item = document.createElement("div");
      item.className = "gallery-item-enhanced";
      item.setAttribute("data-caption", captions[index]);
      item.setAttribute("role", "button");
      item.setAttribute("tabindex", "0");
      item.setAttribute("aria-label", "View " + captions[index]);

      var img = document.createElement("img");
      img.src = src;
      img.alt = captions[index];
      img.loading = "lazy";
      img.decoding = "async";

      var skeleton = document.createElement("div");
      skeleton.className = "gallery-skeleton";
      item.appendChild(img);
      item.appendChild(skeleton);

      function markLoaded() {
        skeleton.classList.add("loaded");
      }
      if (img.complete) markLoaded();
      else {
        img.addEventListener("load", markLoaded);
        img.addEventListener("error", markLoaded);
      }

      function open() {
        openCardGallery(images, captions, index);
      }
      item.addEventListener("click", open);
      item.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });

      gallery.appendChild(item);
    });

    return gallery;
  }

  /* Reuses the site's existing lightbox (script.js) by pointing its
     "active" image list at this card's images. Falls back to opening
     the image in a new tab if the lightbox is unavailable. */
  function openCardGallery(images, captions, index) {
    try {
      if (typeof window.openModal !== "function") throw new Error("no lightbox");
      activeImages = images;
      activeCaptions = captions;
      var caption = document.getElementById("modal-caption");
      if (caption) caption.style.display = "";
      window.openModal(index);
    } catch (err) {
      window.open(images[index], "_blank", "noopener");
    }
  }

  function isHttpUrl(value) {
    return typeof value === "string" && /^https?:\/\//i.test(value);
  }

  function isImageUrl(value) {
    return isHttpUrl(value);
  }
})();
