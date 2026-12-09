/* ============================================================
   Admin page for the Supabase card system (admin.html).
   Sign in -> add cards with images -> they appear on the site.
   ============================================================ */
(function () {
  "use strict";

  var cfg = window.CARDS_CONFIG || {};
  var table = cfg.table || "cards";
  var bucket = cfg.bucket || "card-images";
  var client = null;

  var els = {
    setup: document.getElementById("setup-panel"),
    login: document.getElementById("login-panel"),
    admin: document.getElementById("admin-panel"),
    loginForm: document.getElementById("login-form"),
    loginError: document.getElementById("login-error"),
    email: document.getElementById("email"),
    password: document.getElementById("password"),
    signOut: document.getElementById("signout-btn"),
    form: document.getElementById("card-form"),
    title: document.getElementById("card-title"),
    body: document.getElementById("card-body"),
    link: document.getElementById("card-link"),
    linkLabel: document.getElementById("card-link-label"),
    sort: document.getElementById("card-sort"),
    published: document.getElementById("card-published"),
    files: document.getElementById("card-images"),
    submit: document.getElementById("card-submit"),
    status: document.getElementById("form-status"),
    list: document.getElementById("card-list"),
    emailLabel: document.getElementById("signed-in-as")
  };

  if (!window.supabase || !window.supabase.createClient) {
    showOnly("setup");
    setSetupText(
      "The Supabase library could not be loaded. Check your internet connection and reload this page."
    );
    return;
  }

  if (!isConfigured()) {
    showOnly("setup");
    return;
  }

  client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  client.auth.getSession().then(function (result) {
    var session = result.data && result.data.session;
    render(session);
  });

  client.auth.onAuthStateChange(function (_event, session) {
    render(session);
  });

  if (els.loginForm) els.loginForm.addEventListener("submit", onLogin);
  if (els.signOut) els.signOut.addEventListener("click", onSignOut);
  if (els.form) els.form.addEventListener("submit", onCreate);

  function isConfigured() {
    var url = String(cfg.supabaseUrl || "");
    var key = String(cfg.supabaseAnonKey || "");
    return (
      url &&
      key &&
      url.indexOf("YOUR-PROJECT") === -1 &&
      key.indexOf("PASTE") === -1
    );
  }

  function setSetupText(message) {
    var slot = document.getElementById("setup-message");
    if (slot) slot.textContent = message;
  }

  function showOnly(name) {
    ["setup", "login", "admin"].forEach(function (key) {
      var el = els[key];
      if (el) el.hidden = key !== name;
    });
    if (els.signOut) els.signOut.hidden = name !== "admin";
  }

  function render(session) {
    if (session && session.user) {
      showOnly("admin");
      if (els.emailLabel) els.emailLabel.textContent = session.user.email || "";
      loadCards();
    } else {
      showOnly("login");
    }
  }

  function onLogin(event) {
    event.preventDefault();
    setLoginError("");
    var button = els.loginForm.querySelector("button[type=submit]");
    if (button) button.disabled = true;

    client.auth
      .signInWithPassword({
        email: els.email.value.trim(),
        password: els.password.value
      })
      .then(function (result) {
        if (result.error) throw result.error;
        els.loginForm.reset();
      })
      .catch(function (err) {
        setLoginError(err && err.message ? err.message : "Could not sign in.");
      })
      .then(function () {
        if (button) button.disabled = false;
      });
  }

  function onSignOut() {
    client.auth.signOut();
  }

  function setLoginError(message) {
    if (!els.loginError) return;
    els.loginError.textContent = message;
    els.loginError.hidden = !message;
  }

  function setStatus(message, kind) {
    if (!els.status) return;
    els.status.textContent = message;
    els.status.className = "status" + (kind ? " status-" + kind : "");
    els.status.hidden = !message;
  }

  function onCreate(event) {
    event.preventDefault();
    var title = els.title.value.trim();
    if (!title) {
      setStatus("A title is required.", "error");
      return;
    }

    var files = els.files && els.files.files ? Array.prototype.slice.call(els.files.files) : [];
    var link = els.link.value.trim();
    var linkLabel = els.linkLabel.value.trim();
    if (link && !/^https?:\/\//i.test(link)) {
      setStatus("The link must start with http:// or https://", "error");
      return;
    }

    els.submit.disabled = true;
    setStatus("Uploading images…", "info");

    uploadImages(files)
      .then(function (urls) {
        setStatus("Saving card…", "info");
        return client.from(table).insert({
          title: title,
          body: els.body.value.trim(),
          images: urls,
          link_url: link || null,
          link_label: linkLabel || null,
          sort_order: parseInt(els.sort.value, 10) || 100,
          published: !!els.published.checked
        });
      })
      .then(function (result) {
        if (result.error) throw result.error;
        els.form.reset();
        els.sort.value = "100";
        els.published.checked = true;
        setStatus("Card added. It is live on the site now.", "ok");
        loadCards();
      })
      .catch(function (err) {
        setStatus(err && err.message ? err.message : "Could not save the card.", "error");
      })
      .then(function () {
        els.submit.disabled = false;
      });
  }

  function uploadImages(files) {
    var urls = [];
    return files.reduce(function (chain, file) {
      return chain.then(function () {
        if (!/^image\//i.test(file.type)) return;
        var ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
        var path =
          Date.now() +
          "-" +
          Math.random().toString(36).slice(2, 8) +
          "." +
          ext;
        return client.storage
          .from(bucket)
          .upload(path, file, { cacheControl: "31536000", upsert: false })
          .then(function (result) {
            if (result.error) throw result.error;
            var pub = client.storage.from(bucket).getPublicUrl(path);
            urls.push(pub.data.publicUrl);
          });
      });
    }, Promise.resolve()).then(function () {
      return urls;
    });
  }

  function loadCards() {
    if (!els.list) return;
    els.list.innerHTML = "<p class=\"muted\">Loading…</p>";

    client
      .from(table)
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false })
      .then(function (result) {
        if (result.error) throw result.error;
        renderList(result.data || []);
      })
      .catch(function (err) {
        els.list.innerHTML = "";
        var p = document.createElement("p");
        p.className = "status status-error";
        p.textContent = err && err.message ? err.message : "Could not load cards.";
        els.list.appendChild(p);
      });
  }

  function renderList(cards) {
    els.list.innerHTML = "";
    if (!cards.length) {
      var empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No cards yet. Add your first one.";
      els.list.appendChild(empty);
      return;
    }

    cards.forEach(function (card) {
      var row = document.createElement("article");
      row.className = "card-row";

      var thumb = document.createElement("div");
      thumb.className = "card-thumb";
      var first = Array.isArray(card.images) ? card.images[0] : null;
      if (first) {
        var img = document.createElement("img");
        img.src = first;
        img.alt = "";
        img.loading = "lazy";
        thumb.appendChild(img);
      } else {
        thumb.textContent = "no image";
      }

      var info = document.createElement("div");
      info.className = "card-info";
      var h3 = document.createElement("h3");
      h3.textContent = card.title || "Untitled";
      var meta = document.createElement("p");
      meta.className = "muted";
      meta.textContent =
        (card.published ? "Published" : "Draft") +
        " · order " +
        (card.sort_order == null ? 100 : card.sort_order);
      info.appendChild(h3);
      info.appendChild(meta);

      var del = document.createElement("button");
      del.type = "button";
      del.className = "danger";
      del.textContent = "Delete";
      del.addEventListener("click", function () {
        if (!window.confirm('Delete "' + (card.title || "Untitled") + '"?')) return;
        del.disabled = true;
        deleteCard(card).then(loadCards);
      });

      row.appendChild(thumb);
      row.appendChild(info);
      row.appendChild(del);
      els.list.appendChild(row);
    });
  }

  function deleteCard(card) {
    return client
      .from(table)
      .delete()
      .eq("id", card.id)
      .then(function (result) {
        if (result.error) throw result.error;
        var paths = (Array.isArray(card.images) ? card.images : [])
          .map(storagePath)
          .filter(Boolean);
        if (paths.length) return client.storage.from(bucket).remove(paths);
      })
      .catch(function (err) {
        setStatus(err && err.message ? err.message : "Could not delete the card.", "error");
      });
  }

  function storagePath(url) {
    var marker = "/storage/v1/object/public/" + bucket + "/";
    var index = String(url).indexOf(marker);
    return index === -1 ? null : String(url).slice(index + marker.length);
  }
})();
