const form = document.getElementById("predict-form");
const imageInput = document.getElementById("image-input");
const resultText = document.getElementById("result-text");
const resultSubtext = document.getElementById("result-subtext");
const previewImage = document.getElementById("preview-image");
const previewPlaceholder = document.getElementById("preview-placeholder");
const uploadArea = document.querySelector(".upload-area");
const resetBtn = document.getElementById("reset-btn");
const submitBtn = document.querySelector(".primary-btn");

const setResult = (message, subtext = "") => {
  resultText.textContent = message;
  resultSubtext.textContent = subtext;
};

const setLoading = (isLoading) => {
  if (isLoading) {
    submitBtn.classList.add("loading");
    submitBtn.textContent = "Analyzing...";
    submitBtn.disabled = true;
  } else {
    submitBtn.classList.remove("loading");
    submitBtn.textContent = "Analyze leaf";
    submitBtn.disabled = false;
  }
};

const showPreview = (file) => {
  if (!file) {
    previewImage.src = "";
    previewImage.classList.add("hidden");
    previewPlaceholder.classList.remove("hidden");
    return;
  }

  const reader = new FileReader();
  reader.onload = (event) => {
    previewImage.src = event.target.result;
    previewImage.classList.remove("hidden");
    previewPlaceholder.classList.add("hidden");
  };
  reader.readAsDataURL(file);
};

const labels = [
  "Healthy",
  "Strawberry Leaf Scorch",
  "Late Blight",
  "Bacterial Spot",
  "Black Rot",
  "Common Rust",
  "Northern Leaf Blight",
  "Powdery Mild Dew",
];

const isNumericArray = (value) =>
  Array.isArray(value) && value.length && value.every((item) => typeof item === "number");

const bestFromNumericArray = (values) => {
  let bestIndex = 0;
  let bestValue = values[0];
  values.forEach((value, index) => {
    if (value > bestValue) {
      bestValue = value;
      bestIndex = index;
    }
  });
  return {
    label: labels[bestIndex] || `Class ${bestIndex}`,
    confidence: bestValue,
  };
};

const bestFromObjectScores = (value) => {
  const entries = Object.entries(value).filter(([, score]) => typeof score === "number");
  if (!entries.length) return null;
  entries.sort((a, b) => b[1] - a[1]);
  const [label, score] = entries[0];
  return { label, confidence: score };
};

const extractString = (value) => {
  if (typeof value === "string") return value;
  if (isNumericArray(value)) {
    return bestFromNumericArray(value).label;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return labels[value] || `Class ${value}`;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      const result = extractString(entry);
      if (result) return result;
    }
  }
  if (value && typeof value === "object") {
    if ("predicted_label" in value && typeof value.predicted_label === "string") {
      return value.predicted_label;
    }
    const scored = bestFromObjectScores(value);
    if (scored) return scored.label;
    for (const key of Object.keys(value)) {
      const result = extractString(value[key]);
      if (result) return result;
    }
  }
  return "";
};

const formatPrediction = (data) => {
  if (!data) return "Unknown result";

  if (typeof data === "string") return data;

  if (typeof data === "number") {
    return labels[data] || `Class ${data}`;
  }

  if (typeof data === "object") {
    const preferredKeys = [
      "predicted_label",
      "confidence",
      "all_confidences",
      "class",
      "prediction",
      "label",
      "result",
      "disease",
      "predicted_class",
      "class_name",
      "class_label",
      "index",
    ];
    for (const key of preferredKeys) {
      if (key in data) {
        const value = data[key];
        if (key === "predicted_label" && typeof value === "string") {
          return value;
        }
        if (key === "all_confidences" && value && typeof value === "object") {
          const scored = bestFromObjectScores(value);
          if (scored) return scored.label;
        }
        if (isNumericArray(value)) {
          return bestFromNumericArray(value).label;
        }
        if (value && typeof value === "object") {
          const scored = bestFromObjectScores(value);
          if (scored) return scored.label;
        }
        const result = extractString(value);
        if (result) return result;
      }
    }
    if (isNumericArray(data)) {
      return bestFromNumericArray(data).label;
    }
    const fallback = extractString(data);
    if (fallback) return fallback;
  }

  return "Unknown result";
};

const formatConfidence = (data) => {
  if (!data || typeof data !== "object") return "";
  if (typeof data.confidence === "number") {
    return `Confidence ${(data.confidence * 100).toFixed(1)}%`;
  }
  if (data.all_confidences && typeof data.all_confidences === "object") {
    const scored = bestFromObjectScores(data.all_confidences);
    if (scored) {
      return `Confidence ${(scored.confidence * 100).toFixed(1)}%`;
    }
  }
  return "";
};

const handleFiles = (files) => {
  if (!files || !files.length) return;
  const [file] = files;
  const dataTransfer = new DataTransfer();
  dataTransfer.items.add(file);
  imageInput.files = dataTransfer.files;
  showPreview(file);
  setResult("Ready to analyze.", "Click analyze to start the prediction.");
};

imageInput.addEventListener("change", (event) => {
  handleFiles(event.target.files);
});

uploadArea.addEventListener("dragover", (event) => {
  event.preventDefault();
  uploadArea.classList.add("dragover");
});

uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("dragover");
});

uploadArea.addEventListener("drop", (event) => {
  event.preventDefault();
  uploadArea.classList.remove("dragover");
  handleFiles(event.dataTransfer.files);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!imageInput.files.length) {
    setResult("No image selected.", "Please upload a leaf image to continue.");
    return;
  }

  const formData = new FormData();
  formData.append("file", imageInput.files[0]);

  setLoading(true);
  setResult("Processing image...", "This usually takes a few seconds.");

  try {
    const response = await fetch("/predict", {
      method: "POST",
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      const status = data.status_code ? ` (status ${data.status_code})` : "";
      setResult(`Prediction failed${status}.`, data.error || "Please try again.");
      return;
    }

    const prediction = formatPrediction(data);
    const confidence = formatConfidence(data);
    setResult(prediction, confidence || "Prediction complete.");
  } catch (error) {
    setResult("Network error.", "Please check your connection and try again.");
  } finally {
    setLoading(false);
  }
});

resetBtn.addEventListener("click", () => {
  imageInput.value = "";
  showPreview(null);
  setResult("Upload a leaf image to begin.", "");
});
