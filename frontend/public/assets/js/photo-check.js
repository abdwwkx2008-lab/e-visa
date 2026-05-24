/**
 * Клиентская проверка изображения документа/фото.
 * @param {File} file
 * @returns {Promise<{ valid: boolean, errors: string[] }>}
 */
async function validatePhoto(file) {
  var errors = [];
  var maxBytes = 10 * 1024 * 1024;
  var allowed = ['image/jpeg', 'image/png', 'image/webp'];

  if (!file) {
    return { valid: false, errors: ['Файл не выбран.'] };
  }

  if (file.size > maxBytes) {
    errors.push('Файл слишком большой (максимум 10 МБ).');
  }

  if (allowed.indexOf(file.type) === -1) {
    errors.push('Неподдерживаемый формат. Используйте JPG, PNG или WebP.');
    return { valid: false, errors: errors };
  }

  var imageData;
  try {
    imageData = await loadImageData(file);
  } catch (e) {
    errors.push('Не удалось прочитать изображение. Файл может быть повреждён.');
    return { valid: false, errors: errors };
  }

  if (imageData.width < 400 || imageData.height < 400) {
    errors.push('Разрешение слишком низкое (минимум 400×400 пикселей).');
  }

  var brightness = calcBrightness(imageData.data);
  if (brightness < 40) {
    errors.push('Изображение слишком тёмное.');
  } else if (brightness > 220) {
    errors.push('Изображение слишком яркое или засвечено.');
  }

  var blurScore = calcLaplacianVariance(imageData.data, imageData.width, imageData.height);
  if (blurScore < 80) {
    errors.push('Изображение размытое. Загрузите более чёткое фото.');
  }

  return {
    valid: errors.length === 0,
    errors: errors,
  };
}

function loadImageData(file) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    var url = URL.createObjectURL(file);
    img.onload = function () {
      try {
        var canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        var ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        var data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        resolve({
          width: canvas.width,
          height: canvas.height,
          data: data.data,
        });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error('bad image'));
    };
    img.src = url;
  });
}

function calcBrightness(rgba) {
  var sum = 0;
  var px = 0;
  for (var i = 0; i < rgba.length; i += 4) {
    var r = rgba[i];
    var g = rgba[i + 1];
    var b = rgba[i + 2];
    var y = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += y;
    px += 1;
  }
  return px ? sum / px : 0;
}

function calcLaplacianVariance(rgba, width, height) {
  if (width < 3 || height < 3) return 0;
  var gray = new Float32Array(width * height);

  for (var y = 0; y < height; y++) {
    for (var x = 0; x < width; x++) {
      var idx = (y * width + x) * 4;
      gray[y * width + x] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    }
  }

  var values = [];
  for (var yy = 1; yy < height - 1; yy++) {
    for (var xx = 1; xx < width - 1; xx++) {
      var c = gray[yy * width + xx];
      var up = gray[(yy - 1) * width + xx];
      var down = gray[(yy + 1) * width + xx];
      var left = gray[yy * width + (xx - 1)];
      var right = gray[yy * width + (xx + 1)];
      var lap = 4 * c - up - down - left - right;
      values.push(lap);
    }
  }
  if (!values.length) return 0;

  var mean = 0;
  for (var i = 0; i < values.length; i++) mean += values[i];
  mean /= values.length;

  var variance = 0;
  for (var j = 0; j < values.length; j++) {
    var d = values[j] - mean;
    variance += d * d;
  }
  return variance / values.length;
}

window.validatePhoto = validatePhoto;
