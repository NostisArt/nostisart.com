/* Nostis Art — request form.
   Before sending, shrinks chosen photos in the browser so the whole request stays
   under FormSubmit's 10 MB limit, then submits the form normally to FormSubmit,
   which emails it (with photos attached) to studio@nostisart.com.
   Without JavaScript, or in very old browsers, the form still submits as-is. */
(function () {
  'use strict';

  var MAX_PHOTOS = 3;
  var MAX_EDGE = 1800;                  // longest side of a resized photo, in pixels
  var JPEG_QUALITY = 0.82;
  var MAX_TOTAL_BYTES = 9 * 1024 * 1024;

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  var form = document.getElementById('consultation-form');
  if (!form) return;

  var photoInput = document.getElementById('f-photos');
  var photoList = document.getElementById('photo-list');
  var errorBox = document.getElementById('form-error');
  var submitBtn = document.getElementById('form-submit');
  var replyTo = document.getElementById('f-replyto');
  var emailInput = document.getElementById('f-email');
  var slots = [1, 2, 3].map(function (n) { return form.querySelector('input[name="photo-' + n + '"]'); });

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
    submitBtn.disabled = false;
    submitBtn.textContent = 'Send request';
  }

  function canMoveFiles() {
    try { return typeof DataTransfer === 'function' && !!new DataTransfer().items; }
    catch (e) { return false; }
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

  function put(input, files) {
    var dt = new DataTransfer();
    files.forEach(function (f) { dt.items.add(f); });
    input.files = dt.files;
  }

  form.addEventListener('submit', function (event) {
    if (replyTo && emailInput) replyTo.value = emailInput.value;
    var photos = chosenPhotos();
    if (!photos.length || !canMoveFiles()) return; // nothing to shrink: let the form send normally

    event.preventDefault();
    errorBox.classList.add('hidden');
    if (!form.reportValidity()) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending…';

    Promise.all(photos.map(shrink)).then(function (small) {
      var total = small.reduce(function (sum, f) { return sum + f.size; }, 0);
      if (total > MAX_TOTAL_BYTES) {
        resetButton();
        showError('Those photos are too large to send together. Try fewer photos, or email them to <a href="mailto:studio@nostisart.com">studio@nostisart.com</a>.');
        return;
      }
      slots.forEach(function (slot, i) { put(slot, small[i] ? [small[i]] : []); });
      put(photoInput, []);   // the originals stay on the visitor's device
      form.submit();
    }).catch(function () {
      resetButton();
      showError('Sorry, something went wrong with the photos. Please try again, or email <a href="mailto:studio@nostisart.com">studio@nostisart.com</a>.');
    });
  });
})();
