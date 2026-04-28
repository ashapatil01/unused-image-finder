import "../assets/css/style.css";
import JSZip, { forEach } from "jszip";


let spriteSheet = [];
let atlasData = null;
let extractedSprites = [];
let inputImageName = null;
let allSpriteElements = [];
let extractedJsonSpriteName = [];
let altasSpriteName = [];
let uncommonSprite = [];
let imageData = [];
let isError = false;

function log(message, type = "info") {
	const console = document.getElementById("console");
	const line = document.createElement("div");
	line.className = type;
	const timestamp = new Date().toLocaleTimeString();

	// Handle objects and arrays
	if (typeof message === "object") {
		message = JSON.stringify(message, null, 2);
	}

	line.textContent = `[${timestamp}] ${message}`;
	console.appendChild(line);
	console.scrollTop = console.scrollHeight;
}

function updateStatus(message) {
	document.getElementById("statusBar").textContent = message;
}

function setupDropZone(dropZone, fileInput, handleFile) {
	try {
		dropZone.addEventListener("dragover", (e) => {
			e.preventDefault();
			dropZone.classList.add("drag-over");
		});

		dropZone.addEventListener("dragleave", () => {
			dropZone.classList.remove("drag-over");
		});

		dropZone.addEventListener("drop", (e) => {
			e.preventDefault();
			dropZone.classList.remove("drag-over");
			handleFile(e.dataTransfer.files);
		});

		dropZone.addEventListener("click", () => {
			fileInput.click();
		});

		fileInput.addEventListener("change", (e) => {
			if (e.target.files.length > 0) {
				handleFile(e.target.files);
			}
		});
	} catch (error) {
		log(`Error setting up drop zone: ${error.message}`, "error");
	}
}


//handles atlas input files 
async function handleatlasFile(file) {
	try {
		await handleAtlasFile(file);
		console.log("Extracted atlas SpriteName from Spine Files :", altasSpriteName);

		updateStatus(`Extracted ${altasSpriteName.length} image names from atlas files`);

		if (extractedJsonSpriteName.length != 0 && spriteSheet.length != 0) {
			const elmt = filterSrites(extractedJsonSpriteName, altasSpriteName)
			console.log("unused sprite list :", elmt);
			drawAndDownUnusedSprite();
			updateStatus(`Found ${elmt.length} unused image`);
		}

		return;
	} catch (error) {
		log(error.message, "error");
		updateStatus("Error loading image");
	}
}

//handles png/jpeg image input files
async function handleImageFile(files) {
	try {

		const promises = [];

		log(`Loading images...`, "info");

		for (let index = 0; index < files.length; index++) {
			const fileElmt = files[index];

			if (!fileElmt.type.startsWith("image/")) {
				promises.push(Promise.reject(new Error("Invalid file type. Please upload an image file.")));
				window.alert("Invalid file type. Please upload an image file.")
				break;
			}

			promises.push(new Promise((resolve, reject) => {
				updateStatus("Loading image...");

				const reader = new FileReader();

				reader.onload = (e) => {
					const img = new Image();
					img.onload = () => {
						img.name = fileElmt.name;
						spriteSheet.push(img);
						// log(`Image loaded: ${img.width}x${img.height}`, "info");
						// updateStatus("Image loaded successfully");
						inputImageName = fileElmt.name;
						resolve(img);
					};
					img.onerror = (error) => {
						log(`Failed to load image: ${error.message || error}`, "error");
						reject(new Error(`Failed to load image: ${fileElmt.name}`));
					};
					img.src = e.target.result;
				};
				reader.onerror = (error) => {
					log(`Failed to read file: ${error.message || error}`, "error");
					reject(new Error(`Failed to read file: ${fileElmt.name}`));
				};

				reader.readAsDataURL(fileElmt);
			}));
		}
		await Promise.all(promises);

		updateStatus(`Extracted ${spriteSheet.length} png files`);

		log(`Image loaded successfully...`);

		if (extractedJsonSpriteName.length != 0 && altasSpriteName.length != 0) {
			const elmt = filterSrites(extractedJsonSpriteName, altasSpriteName)
			console.log("unused sprite list :", elmt);
			drawAndDownUnusedSprite();
			updateStatus(`Found ${elmt.length} unused image`);
		}
	} catch (error) {
		log(error.message, "error");
		updateStatus("Error loading image");
	}
}

//extracting atlas files
async function handleAtlasFile(files) {
	const promises = [];

	log(`Processing atlas files`);

	for (let index = 0; index < files.length; index++) {
		const element = files[index];

		if (element.type.startsWith("image/") || element.type.startsWith('application/json')) {
			window.alert("Invalid input file format: Please upload atlas format input");
			break;
		}

		if (element) {
			promises.push(new Promise((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = async function (e) {
					const fileContent = e.target.result;
					const extractedNames = await extractImageAndTextNames(fileContent);
					resolve(extractedNames);
				};
				reader.onerror = function (e) {
					reject(new Error("Error reading file: " + element.name));
				};

				reader.readAsText(element);
			}));
		}
	}
	await Promise.all(promises);

	log(`atlas files processed`);
}


//function to extract image name from atlas files
async function extractImageAndTextNames(atlasContent) {
	const lines = atlasContent.split('\n');

	// image names (like No_win_Fire_00000, roots_00000)
	const imageNamePattern = /^[a-zA-Z_]+\d+$/;
	const atlasFileNamePattern = /^[a-zA-Z_]+\d*\.png$/;
	const propertyLinePattern = /^(size|filter|pma|bounds|rotate):/;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].trim();

		if (line === "") {
			continue;
		}

		// Check if it's an atlas file name
		if (atlasFileNamePattern.test(line)) {
			continue;
		}

		// Check if it's a property line
		if (propertyLinePattern.test(line)) {
			continue;
		}

		if (!imageNamePattern.test(line)) {
			altasSpriteName.push(line);
		} else {
			if (i + 1 < lines.length && lines[i + 1].trim().startsWith("bounds:")) {
				altasSpriteName.push(line);
			}
		}
	}
	return altasSpriteName;
}


//handles JSON input files
async function handleJSONFile(files) {
	isError = false;
	try {
		const promises = []; // Array to store Promises for each file

		log("Started JSON files extraction...", "info");

		for (let index = 0; index < files.length; index++) {
			const fileElement = files[index];
			// log(`Loading JSON: ${fileElement.name}`, "info");
			updateStatus("Loading JSON...");
			promises.push(new Promise((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = async (e) => {
					try {
						atlasData = null;
						atlasData = JSON.parse(e.target.result);
						// log("JSON parsed successfully", "info");
						// updateStatus("JSON loaded successfully");
						if (isError) {
							return
						}
						await storeJSON();
						resolve();
					} catch (error) {
						isError = true
						reject(new Error(`Invalid JSON format: ${error.message}`));
					}
				};
				reader.onerror = (error) => {
					reject(new Error(`Failed to read JSON file: ${error}`));
				};
				reader.readAsText(fileElement);
			}));
		}

		// Wait for all file reading and processing promises to resolve
		await Promise.all(promises);

		console.log("extracted Json SpriteName from SpriteSheet:", extractedJsonSpriteName);
		log("JSON file extracted successfully...", "info");
		updateStatus(`Extracted ${extractedJsonSpriteName.length} sprites from JSON files`);

		if (altasSpriteName.length != 0 && spriteSheet.length != 0) {
			const elmt = filterSrites(extractedJsonSpriteName, altasSpriteName)
			console.log("unused sprite list :", elmt);
			drawAndDownUnusedSprite();
			updateStatus(`Found ${elmt.length} unused image`);

		}

	} catch (error) {
		window.alert("Invalid input file format: Please upload JSON format input")
		isError = true
		log(error.message, "error");
		updateStatus("Error loading JSON");
	}
}


//function to store image names from Json files 
async function storeJSON() {
	try {
		updateStatus("Extracting sprites...");

		const preview = document.getElementById("preview");
		preview.innerHTML = "";
		extractedSprites = [];

		const canvas = document.createElement("canvas");
		const ctx = canvas.getContext("2d");

		const meta = atlasData.meta;

		// Handle different JSON structures
		const frames = atlasData.frames || atlasData;

		if (frames === undefined) {
			isError = true;
			log("Invalid JSON structure. Missing 'frames' property.", "error");
			throw new Error("Invalid JSON structure. Missing 'frames' property.");
		}

		let spriteCount = 0;
		const frameEntries = Array.isArray(frames)
			? frames.map((f, i) => [`sprite_${i}`, f])
			: Object.entries(frames);

		imageData.push(atlasData);

		for (const [spriteName, spriteData] of frameEntries) {
			try {
				const frameData = spriteData.frame || spriteData;
				const sourceSize = spriteData.sourceSize;
				const spriteSourceSize = spriteData.spriteSourceSize;

				// Validate required properties
				if (!frameData.x && frameData.x !== 0)
					throw new Error("Missing x coordinate");
				if (!frameData.y && frameData.y !== 0)
					throw new Error("Missing y coordinate");
				if (!frameData.w) throw new Error("Missing width");
				if (!frameData.h) throw new Error("Missing height");

				extractedJsonSpriteName.push(spriteName)

				// Set canvas size based on sprite dimensions
				canvas.width = sourceSize.w;
				canvas.height = sourceSize.h;
				ctx.clearRect(0, 0, canvas.width, canvas.height);

				// Handle polygon trimming if needed
				if (spriteData.vertices) {
					handlePolygonPacking(spriteData, spriteName, ctx);
				}

				// Add all available sprite information
				const info = document.createElement("div");
				info.className = "sprite-info";

				let infoHTML = `<strong>${spriteName}</strong><br>`;
				infoHTML += `Position: (${frameData.x}, ${frameData.y})<br>`;
				infoHTML += `Content Size: ${spriteSourceSize.w}x${spriteSourceSize.h}<br>`;

				if (spriteData.rotated !== undefined) {
					infoHTML += `Rotated: ${spriteData.rotated ? "Yes" : "No"}<br>`;
				}

				if (spriteData.trimmed) {
					infoHTML += `Trimmed: Yes<br>`;
					if (spriteData.spriteSourceSize) {
						infoHTML += `Offset: (${spriteData.spriteSourceSize.x}, ${spriteData.spriteSourceSize.y})<br>`;
					}
					if (spriteData.sourceSize) {
						infoHTML += `Original Size: ${spriteData.sourceSize.w}x${spriteData.sourceSize.h}<br>`;
					}
				}

				if (spriteData.pivot) {
					infoHTML += `Pivot: (${spriteData.pivot.x}, ${spriteData.pivot.y})<br>`;
				}

				info.innerHTML = infoHTML;

				const downloadBtn = document.createElement("button");
				downloadBtn.textContent = "Download";

				const spriteDataURL = canvas.toDataURL();
				downloadBtn.onclick = () => {
					const link = document.createElement("a");
					link.download = `${spriteName}.png`;
					link.href = spriteDataURL;
					link.click();
				};

				spriteCount++;
			} catch (error) {
				window.alert("Wrong JSON File Selected: Please select JSON files from SpriteSheet folder")
				isError = true;
				log(`Error processing sprite ${spriteName}: ${error.message}`, "error");
				log(`Sprite data:`, "error");
				log(spriteData, "error");
				break;
			}
		}

		// Show download all button if sprites were extracted
		const searchSection = document.getElementsByClassName("search-section")[0];
		const downloadAllBtn = document.getElementById("downloadAllBtn");
		if (spriteCount > 0) {
			searchSection.style.display = "flex";
			downloadAllBtn.onclick = downloadAllSprites;
		} else {
			searchSection.style.display = "none";
		}

		// log(`Extracted ${spriteCount} sprites successfully from ${atlasData.meta.image} spritesheet \n`, "info");
	} catch (error) {
		isError = true;
		window.alert("error")
		log(`Extraction error: ${error.message}`, "error");
		updateStatus("Error during extraction");
	}
}

function handlePolygonPacking(spriteData, spriteName, ctx) {
	if (spriteData.vertices.length <= 2) {
		log(
			`Incorrect number of vertices found for sprite: ${spriteName}`,
			"error"
		);
		return;
	}

	if (!spriteData.triangles || spriteData.triangles.length < 1) {
		log(`No triangles found for sprite: ${spriteName}`, "error");
		return;
	}

	const tempCanvas = document.createElement("canvas");
	const tempCtx = tempCanvas.getContext("2d");

	tempCanvas.width = spriteData.sourceSize.w;
	tempCanvas.height = spriteData.sourceSize.h;

	const vertices = spriteData.vertices;
	const triangles = spriteData.triangles;

	tempCtx.beginPath();

	for (let i = 0; i < triangles.length; i++) {
		const triangle = triangles[i];

		tempCtx.moveTo(vertices[triangle[0]][0], vertices[triangle[0]][1]);
		tempCtx.lineTo(vertices[triangle[1]][0], vertices[triangle[1]][1]);
		tempCtx.lineTo(vertices[triangle[2]][0], vertices[triangle[2]][1]);
		tempCtx.closePath();
	}

	tempCtx.fillStyle = "white";
	tempCtx.fill();

	ctx.globalCompositeOperation = "destination-in";
}


//function to filter unused image in spine from spritesheet
function filterSrites(arr1, arr2) {

	const uniqueToArr1 = arr1.filter(item => !arr2.includes(item));

	const uniqueToArr2 = arr2.filter(item => !arr1.includes(item));

	const uncommonElements = uniqueToArr1.concat(uniqueToArr2);

	uncommonElements.sort((a, b) => a - b);

	uncommonSprite.push(uncommonElements);

	return uncommonElements;
}


//function to draw unused image 
async function drawAndDownUnusedSprite() {

	log("Drawing extracted files...");
	updateStatus("Extracting sprites...");

	const preview = document.getElementById("preview");
	preview.innerHTML = "";

	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");

	for (let index = 0; index < imageData.length; index++) {
		const imageElemt = imageData[index];

		const promises = [];

		const meta = imageElemt.meta;

		// Handle different JSON structures
		const frames = imageElemt.frames || imageElemt;

		if (frames === undefined) {
			log("Invalid JSON structure. Missing 'frames' property.", "error");
			throw new Error("Invalid JSON structure. Missing 'frames' property.");
		}

		let spriteCount = 0;
		const frameEntries = Array.isArray(frames)
			? frames.map((f, i) => [`sprite_${i}`, f])
			: Object.entries(frames);


		for (const [spriteName, spriteData] of frameEntries) {
			try {
				if (!uncommonSprite[0].includes(spriteName)) {
					continue
				}

				let namesp;

				spriteSheet.forEach((elm) => {
					if (elm.name === meta.image) {
						namesp = elm
					}
				})

				const SP = namesp;

				promises.push(new Promise((resolve) => {

					const frameData = spriteData.frame || spriteData;
					const sourceSize = spriteData.sourceSize;
					const spriteSourceSize = spriteData.spriteSourceSize;

					// Validate required properties
					if (!frameData.x && frameData.x !== 0)
						throw new Error("Missing x coordinate");
					if (!frameData.y && frameData.y !== 0)
						throw new Error("Missing y coordinate");
					if (!frameData.w) throw new Error("Missing width");
					if (!frameData.h) throw new Error("Missing height");

					// log(`Processing unused sprite: ${spriteName}`, "info");

					canvas.width = sourceSize.w;
					canvas.height = sourceSize.h;
					ctx.clearRect(0, 0, canvas.width, canvas.height);

					// Handle rotation if needed
					if (spriteData.rotated) {
						// log(`Rotating sprite: ${spriteName}`, "info");
						ctx.save();

						const centerX = spriteSourceSize.x + frameData.w / 2;
						const centerY = spriteSourceSize.y + frameData.h / 2;
						ctx.translate(centerX, centerY);

						ctx.rotate(-Math.PI / 2);

						ctx.translate(-frameData.h / 2, -frameData.w / 2);

						ctx.drawImage(
							SP,
							frameData.x,
							frameData.y,
							frameData.h,
							frameData.w,
							0,
							0,
							frameData.h,
							frameData.w
						);

						ctx.restore();
					} else {
						ctx.drawImage(
							SP,
							frameData.x,
							frameData.y,
							frameData.w,
							frameData.h,
							spriteSourceSize.x,
							spriteSourceSize.y,
							frameData.w,
							frameData.h
						);
					}

					// Handle polygon trimming if needed
					if (spriteData.vertices) {
						handlePolygonPacking(spriteData, spriteName, ctx);
					}

					extractedSprites.push({
						name: spriteName,
						dataUrl: canvas.toDataURL(),
					});

					const spriteContainer = document.createElement("div");
					spriteContainer.className = "sprite";

					const spriteImg = new Image();
					spriteImg.src = canvas.toDataURL();
					spriteContainer.appendChild(spriteImg);

					// Add all available sprite information
					const info = document.createElement("div");
					info.className = "sprite-info";

					let infoHTML = `<strong>${spriteName}</strong><br>`;
					infoHTML += `Position: (${frameData.x}, ${frameData.y})<br>`;
					infoHTML += `Content Size: ${spriteSourceSize.w}x${spriteSourceSize.h}<br>`;

					if (spriteData.rotated !== undefined) {
						infoHTML += `Rotated: ${spriteData.rotated ? "Yes" : "No"}<br>`;
					}

					if (spriteData.trimmed) {
						infoHTML += `Trimmed: Yes<br>`;
						if (spriteData.spriteSourceSize) {
							infoHTML += `Offset: (${spriteData.spriteSourceSize.x}, ${spriteData.spriteSourceSize.y})<br>`;
						}
						if (spriteData.sourceSize) {
							infoHTML += `Original Size: ${spriteData.sourceSize.w}x${spriteData.sourceSize.h}<br>`;
						}
					}

					if (spriteData.pivot) {
						infoHTML += `Pivot: (${spriteData.pivot.x}, ${spriteData.pivot.y})<br>`;
					}

					info.innerHTML = infoHTML;
					spriteContainer.appendChild(info);

					const downloadBtn = document.createElement("button");
					downloadBtn.textContent = "Download";

					const spriteDataURL = canvas.toDataURL();
					downloadBtn.onclick = () => {
						const link = document.createElement("a");
						link.download = `${spriteName}.png`;
						link.href = spriteDataURL;
						link.click();
					};
					spriteContainer.appendChild(downloadBtn);

					allSpriteElements.push(spriteContainer);
					preview.appendChild(spriteContainer);
					spriteCount++;
					resolve();
				}));
			} catch (error) {
				log(`Error processing sprite ${spriteName}: ${error.message}`, "error");
				log(`Sprite data:`, "error");
				log(spriteData, "error");
			}
		}

		await Promise.all(promises);

		// Show download all button if sprites were extracted
		const searchSection = document.getElementsByClassName("search-section")[0];
		const downloadAllBtn = document.getElementById("downloadAllBtn");
		if (spriteCount > 0) {
			searchSection.style.display = "flex";
			downloadAllBtn.onclick = downloadAllSprites;
		} else {
			searchSection.style.display = "none";
		}

		// log(`Extracted ${spriteCount} sprites successfully from ${atlasData.meta.image} spritesheet \n`, "info");
		// updateStatus(`Extracted ${uncommonSprite[0].length} unused sprites`);
	}

	log(`Extracted images successfully....`);
}

function filterSprites(searchTerm) {
	const commonSearchTerm = searchTerm.toLowerCase();
	allSpriteElements.forEach((element) => {
		const spriteName = element
			.querySelector(".sprite-info strong")
			.textContent.toLowerCase();
		if (spriteName.toLowerCase().includes(commonSearchTerm)) {
			element.style.display = "";
		} else {
			element.style.display = "none";
		}
	});
}

//download function 
async function downloadAllSprites() {
	const zip = new JSZip();

	extractedSprites.forEach((sprite) => {
		const imageData = sprite.dataUrl.split(",")[1];
		zip.file(`${sprite.name}.png`, imageData, { base64: true });
	});

	// Generate ZIP and trigger download
	const content = await zip.generateAsync({ type: "blob" });
	const link = document.createElement("a");
	link.download = `${inputImageName.split("_")[0]}_unused_sprites.zip`;
	link.href = URL.createObjectURL(content);
	link.click();
}

// Setup drop zones
setupDropZone(
	document.getElementById("atlasDropZone"),
	document.getElementById("atlasInput"),
	handleatlasFile
);

setupDropZone(
	document.getElementById("jsonDropZone"),
	document.getElementById("jsonInput"),
	handleJSONFile
);

setupDropZone(
	document.getElementById("imageDropZone"),
	document.getElementById("imageInput"),
	handleImageFile
);

document.getElementById("searchInput").addEventListener("input", (e) => {
	filterSprites(e.target.value);
});

log("Application initialized", "info");
