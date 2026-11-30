/* Nostis Art — request form.
   Shrinks photos in the browser so a submission stays under Netlify's 8 MB limit,
   then sends the form to Netlify Forms. Without JavaScript the form still posts normally. */
(function () {
  'use strict';

  var MAX_PHOTOS = 3;
  var MAX_EDGE = 1800;          // longest side of a resized photo, in pixels
  var JPEG_QUALITY = 0.82;
  var MAX_TOTAL_BYTES = 7.5 * 1024 * 1024;

  var form = document.getElementById('consultation-form');
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
  if (!form) return;

  var photoInput = document.getElementById('f-photos');
  var photoList = document.getElementById('photo-list');
  var errorBox = document.getElementById('form-error');
  var submitBtn = document.getElementById('form-submit');

  // "Start a trade request" pre-selects the trade option.
  document.querySelectorAll('[data-role]').forEach(function (link) {
    link.addEventListener('click', function () {
      var value = link.getAttribute('data-role');
      var radio = form.querySelector('input[name="role"][value="' + value + '"]');
      if (radio) radio.checked = true;
    });
  });

  function selectedPhotos() {
    return photoInput && photoInput.files ? Array.prototype.slice.call(photoInput.files, 0, MAX_PHOTOS) : [];
  }

  if (photoInput) {
    photoInput.addEventListener('change', function () {
      var all = photoInput.files ? photoInput.files.length : 0;
      var files = selectedPhotos();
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

  form.addEventListener('submit', function (event) {
    if (!window.fetch || !window.FormData) return; // let the browser post the form normally
    event.preventDefault();
    errorBox.classList.add('hidden');
    if (!form.reportValidity()) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';

    var data = new FormData(form);
    data.delete('photo-1');
    data.delete('photo-2');
    data.delete('photo-3');

    Promise.all(selectedPhotos().map(shrink)).then(function (photos) {
      var total = 0;
      photos.forEach(function (p, i) {
        total += p.size;
        data.append('photo-' + (i + 1), p, p.name);
      });
      if (total > MAX_TOTAL_BYTES) {
        throw new Error('too-large');
      }
      return fetch('/', { method: 'POST', body: data });
    }).then(function (res) {
      if (!res.ok) throw new Error('status ' + res.status);
      window.location.href = form.getAttribute('action') || '/thank-you.html';
    }).catch(function (err) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send request';
      if (err && err.message === 'too-large') {
        showError('Those photos are too large to send together. Try fewer photos, or email them to <a href="mailto:studio@nostisart.com">studio@nostisart.com</a>.');
      } else {
        showError('Sorry, your request didn’t go through. Please try again, or email <a href="mailto:studio@nostisart.com">studio@nostisart.com</a> or call <a href="tel:+15594742385">(559) 474-2385</a>.');
      }
    });
  });
})();
