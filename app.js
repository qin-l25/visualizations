"use strict";

const gallery = document.querySelector("#gallery");
const players = new Set();

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createDataset(dataset, sectionIndex) {
  const section = element("section", "dataset");
  section.id = dataset.id;
  section.classList.toggle("dataset-wide", dataset.samples.some(sample => sample.width / sample.height >= 3.5));
  section.setAttribute("aria-labelledby", `${dataset.id}-title`);
  const heading = element("div", "section-heading");
  const titleGroup = element("div", "section-title");
  titleGroup.append(element("span", "section-index", String(sectionIndex + 1).padStart(2, "0")));
  const title = element("h2", "", dataset.title);
  title.id = `${dataset.id}-title`;
  titleGroup.append(title);
  heading.append(titleGroup, element("span", "dataset-count", `${dataset.samples.length} samples`));

  const layout = element("div", "dataset-layout");
  const playerArea = element("div", "player-area");
  const surface = element("div", "video-surface");
  const video = element("video");
  video.controls = true;
  video.playsInline = true;
  video.muted = true;
  video.loop = true;
  video.preload = "none";
  const cover = element("button", "poster-cover");
  cover.type = "button";
  const coverImage = element("img");
  coverImage.alt = "";
  const playIcon = element("span", "cover-play");
  playIcon.setAttribute("aria-hidden", "true");
  playIcon.append(element("span", "play-symbol"));
  cover.append(coverImage, playIcon);
  const error = element("div", "video-error", "This video could not be loaded. Select another sample or reload the page.");
  error.hidden = true;
  error.setAttribute("role", "status");
  surface.append(video, cover, error);
  const caption = element("div", "player-caption");
  const currentSample = element("p", "current-sample");
  currentSample.setAttribute("aria-live", "polite");
  const progress = element("span", "sample-progress");
  caption.append(currentSample, progress);
  playerArea.append(surface, caption);

  const selector = element("aside", "sample-selector");
  selector.setAttribute("aria-label", `${dataset.title} sample selection`);
  const selectorHeading = element("div", "selector-heading");
  selectorHeading.append(element("p", "selector-label", "Select a sample"));
  const steps = element("div", "step-controls");
  const previous = element("button", "step-button", "←");
  const next = element("button", "step-button", "→");
  previous.type = next.type = "button";
  previous.setAttribute("aria-label", `Previous ${dataset.title} sample`);
  next.setAttribute("aria-label", `Next ${dataset.title} sample`);
  steps.append(previous, next);
  selectorHeading.append(steps);
  const list = element("div", "sample-list");
  const buttons = [];
  let selectedIndex = -1;
  let selectionVersion = 0;

  function selectSample(index, autoplay = true, reveal = false) {
    const sample = dataset.samples[index];
    if (index === selectedIndex) {
      if (autoplay) video.play().catch(() => {});
      return;
    }
    selectedIndex = index;
    const version = ++selectionVersion;
    video.pause();
    error.hidden = true;
    cover.hidden = false;
    coverImage.src = sample.poster;
    cover.setAttribute("aria-label", `Play ${dataset.title}: ${sample.name}`);
    video.poster = sample.poster;
    video.src = sample.video;
    video.style.setProperty("--video-ratio", `${sample.width} / ${sample.height}`);
    video.setAttribute("aria-label", `${dataset.title}: ${sample.name}`);
    currentSample.textContent = sample.name;
    progress.textContent = `${String(index + 1).padStart(2, "0")} / ${String(dataset.samples.length).padStart(2, "0")}`;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    video.load();
    if (autoplay) {
      video.play().catch(() => {
        if (version === selectionVersion && video.error) error.hidden = false;
      });
    }
    if (reveal) {
      // Scroll only the thumbnail strip, keeping the video in the page viewport.
      const button = buttons[index];
      if (section.classList.contains("dataset-wide") || matchMedia("(max-width: 700px)").matches) {
        list.scrollTo({left: button.offsetLeft - list.offsetLeft, behavior: "smooth"});
      } else {
        const top = button.offsetTop - list.offsetTop;
        if (top < list.scrollTop || top + button.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTo({top: Math.max(0, top - 10), behavior: "smooth"});
        }
      }
    }
  }

  dataset.samples.forEach((sample, index) => {
    const button = element("button", "sample-button");
    button.type = "button";
    button.setAttribute("aria-label", `Play ${sample.name}, sample ${index + 1} of ${dataset.samples.length}`);
    button.setAttribute("aria-pressed", "false");
    const frame = element("span", "thumb-frame");
    frame.style.setProperty("--thumb-ratio", `${sample.width} / ${sample.height}`);
    const image = element("img");
    image.src = sample.poster;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.width = sample.posterWidth;
    image.height = sample.posterHeight;
    frame.append(image, element("span", "selection-dot"));
    button.append(frame, element("span", "sample-name", sample.name));
    button.addEventListener("click", () => selectSample(index));
    list.append(button);
    buttons.push(button);
  });
  previous.addEventListener("click", () => selectSample((selectedIndex - 1 + dataset.samples.length) % dataset.samples.length, true, true));
  next.addEventListener("click", () => selectSample((selectedIndex + 1) % dataset.samples.length, true, true));
  cover.addEventListener("click", () => video.play().catch(() => {}));
  video.addEventListener("playing", () => { cover.hidden = true; });
  video.addEventListener("play", () => {
    players.forEach(other => { if (other !== video) other.pause(); });
  });
  video.addEventListener("error", () => { error.hidden = false; });
  players.add(video);
  selector.append(selectorHeading, list);
  layout.append(playerArea, selector);
  section.append(heading, layout);
  selectSample(0, false);
  return section;
}

async function init() {
  try {
    const response = await fetch("data/datasets.json", {cache: "no-store"});
    if (!response.ok) throw new Error(`Catalog HTTP ${response.status}`);
    const catalog = await response.json();
    if (!catalog.datasets?.length || catalog.datasets.some(d => !d.samples?.length)) {
      throw new Error("The sample catalog is empty.");
    }
    gallery.replaceChildren(...catalog.datasets.map(createDataset));
    const links = [...document.querySelectorAll(".dataset-nav a")];
    const observer = new IntersectionObserver(entries => {
      const entry = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (entry) links.forEach(link => link.classList.toggle("active", link.hash === `#${entry.target.id}`));
    }, {rootMargin: "-5% 0px -45% 0px", threshold: [0, .1, .3, .5]});
    document.querySelectorAll(".dataset").forEach(section => observer.observe(section));
  } catch (error) {
    gallery.replaceChildren(element("p", "page-status", "The gallery could not be loaded. Start serve.py and open the local preview URL."));
    console.error(error);
  }
}

init();
