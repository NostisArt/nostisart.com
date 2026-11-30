/* Nostis Art — request form.
   Sends the request to Forminit (forminit.com), which stores it and emails it to the studio.
   Chosen photos are shrunk in the browser first, so even big phone photos send quickly.
   Without JavaScript the form still posts straight to Forminit as a normal form. */
(function () {
  'use strict';

  var MAX_PHOTOS = 3;
  var MAX_EDGE = 1800;                    // longest side of a resized photo, in pixels
  var JPEG_QUALITY = 0.82;
  var MAX_TOTAL_BYTES = 20 * 1024 * 1024; // Forminit accepts up to 25 MB per request
  var TIMEOUT_MS = 30000;
  var THANK_YOU = '/thank-you.html';
  var EMAIL_LINK = '<a href="mailto:studio@nostisart.com">studio@nostisart.com</a>';

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  var form = document.getElementById('consultation-form');
  if (!form || !window.fetch || !window.FormData) return;

  var photoInput = document.getElementById('f-photos');
  var photoList = document.getElementById('photo-list');
  var errorBox = document.getElementById('form-error');
  var submitBtn = document.getElementById('form-submit');
  var sending = false;

  function chosenPhotos() {
    return photoInput && photoInput.files ? Array.prototype.slice.call(photoInput.files, 0, MAX_PHOTOS) : [];
  }

  if (photoInput) {
    photoInput.addEventListener('change', function () {
      var all = photoInput.files ? photoInput.files.length : 0;
      var files = chosenPhotos();
      if (!files.length) { photoList.textContent = ''; return; }
      var names = files.map(function (f) { return f.name; }).join(', ');
      photoList.textContent = files.length + (files.length === 1 ? ' photo added: ' : ' photos added: ') + names +
        (all > MAX_PHOTOS ? ' (only the first ' + MAX_PHOTOS + ' will be sent)' : '');
    });
  }

  function showError(html) {
    errorBox.innerHTML = html;
    errorBox.classList.remove('hidden');
  }

  function resetButton() {
    sending = false;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send request';
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  // Resize a photo to MAX_EDGE and re-encode as JPEG. Falls back to the original if anything fails.
  function shrink(file) {
    if (!file.type || file.type.indexOf('image/') !== 0) return Promise.resolve(file);
    return loadImage(file).then(function (img) {
      var w = img.naturalWidth, h = img.naturalHeight;
      var scale = Math.min(1, MAX_EDGE / Math.max(w, h));
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      return new Promise(function (resolve) {
        canvas.toBlob(function (blob) {
          if (!blob || blob.size >= file.size) { resolve(file); return; }
          var base = file.name.replace(/\.[^.]+$/, '') || 'photo';
          resolve(new File([blob], base + '.jpg', { type: 'image/jpeg' }));
        }, 'image/jpeg', JPEG_QUALITY);
      });
    }).catch(function () { return file; });
  }

  // Everything except the photo picker, which is added separately after resizing.
  // Ticked boxes that share a name are joined into one line ("Art for the walls, Framing only"),
  // because Forminit keeps only the last value when the same name is sent twice.
  function textFields() {
    var data = new FormData();
    var ticked = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled || el.type === 'file' || el.type === 'submit') return;
      if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
      if (el.name.indexOf('fi-') === 0 && !el.value.trim()) return;   // leave out blank optional fields
      if (el.type === 'checkbox') { (ticked[el.name] = ticked[el.name] || []).push(el.value); return; }
      data.append(el.name, el.value);
    });
    Object.keys(ticked).forEach(function (name) { data.append(name, ticked[name].join(', ')); });
    return data;
  }

  function post(data) {
    var controller = window.AbortController ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;
    return fetch(form.getAttribute('action'), {
      method: 'POST',
      body: data,
      headers: { 'Accept': 'application/json' },
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { ok: res.ok, status: res.status, body: body };
      });
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (sending) return;
    errorBox.classList.add('hidden');
    if (!form.reportValidity()) return;

    sending = true;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';

    Promise.all(chosenPhotos().map(shrink)).then(function (photos) {
      var total = photos.reduce(function (sum, f) { return sum + f.size; }, 0);
      if (total > MAX_TOTAL_BYTES) {
        resetButton();
        showError('Those photos are too large to send together. Try fewer photos, or email them to ' + EMAIL_LINK + '.');
        return;
      }
      var data = textFields();
      photos.forEach(function (f) { data.append('fi-file-photos[]', f, f.name); });
      return post(data).then(function (result) {
        if (result.ok) {
          window.location.href = THANK_YOU;
          return;
        }
        resetButton();
        if (result.status === 429) {
          showError('Please wait a few seconds and press Send again.');
        } else {
          showError('Sorry, your request didn\'t go through. Please try again, or email us at ' + EMAIL_LINK + '.');
        }
      });
    }).catch(function () {
      resetButton();
      showError('Sorry, we couldn\'t send your request just now. Please try again, or email us at ' + EMAIL_LINK + '.');
    });
  });
})();
