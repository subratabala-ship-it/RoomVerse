document.addEventListener('DOMContentLoaded', () => {
    const API_BASE_URL = 'http://localhost:5002';
    const propertyForm = document.getElementById('propertyForm');
    const errorMessageDiv = document.getElementById('errorMessage');
    const successMessageDiv = document.getElementById('successMessage');
    const addPhotoBtn = document.getElementById('addPhotoBtn');
    const photoInput = document.getElementById('photoInput');
    const photoPreviewContainer = document.getElementById('photo-preview-container');
    const locBtn = document.getElementById('locBtn');

    let uploadedFiles = []; // To store the File objects

    // --- IMAGE UPLOAD & PREVIEW ---
    addPhotoBtn.addEventListener('click', () => {
        if (uploadedFiles.length >= 5) {
            alert('You can upload a maximum of 5 photos.');
            return;
        }
        photoInput.click();
    });

    photoInput.addEventListener('change', (event) => {
        const files = Array.from(event.target.files);
        files.forEach(file => {
            if (uploadedFiles.length < 5) {
                uploadedFiles.push(file);
                const reader = new FileReader();
                reader.onload = (e) => {
                    const preview = document.createElement('div');
                    preview.className = 'photo-preview';
                    preview.innerHTML = `
                        <img src="${e.target.result}" alt="${file.name}">
                        <button type="button" class="remove-photo-btn">&times;</button>
                    `;
                    preview.querySelector('.remove-photo-btn').addEventListener('click', () => {
                        // Remove file from array and preview from DOM
                        const index = uploadedFiles.indexOf(file);
                        if (index > -1) {
                            uploadedFiles.splice(index, 1);
                        }
                        preview.remove();
                    });
                    photoPreviewContainer.appendChild(preview);
                };
                reader.readAsDataURL(file);
            }
        });
        // Reset the input so the change event fires again for the same file
        photoInput.value = '';
    });

    // --- GEOLOCATION ---
    locBtn.addEventListener('click', () => {
        if (navigator.geolocation) {
            locBtn.textContent = 'Fetching...';
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const { latitude, longitude } = position.coords;
                    // Use a reverse geocoding service to get address from coords
                    // This is a simple example using OpenStreetMap's Nominatim
                    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`)
                        .then(res => res.json())
                        .then(data => {
                            document.getElementById('address').value = data.display_name || 'Could not find address';
                            locBtn.textContent = '📍 Use my location';
                        })
                        .catch(() => {
                            alert('Could not fetch address from your location.');
                            locBtn.textContent = '📍 Use my location';
                        });
                },
                () => {
                    alert('Unable to retrieve your location. Please check your browser settings.');
                    locBtn.textContent = '📍 Use my location';
                }
            );
        } else {
            alert('Geolocation is not supported by your browser.');
        }
    });

    // --- FORM SUBMISSION ---
    propertyForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submitButton = propertyForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        submitButton.textContent = 'Publishing...';
        errorMessageDiv.style.display = 'none';

        const formData = new FormData(propertyForm);

        // **THIS IS THE CRITICAL FIX**
        // Append each uploaded file to the FormData object
        uploadedFiles.forEach(file => {
            formData.append('photos', file);
        });

        try {
            const response = await fetch(`${API_BASE_URL}/api/properties`, {
                method: 'POST',
                body: formData, // No 'Content-Type' header needed, browser sets it with boundary
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'An unknown error occurred.');
            }

            successMessageDiv.style.display = 'block';
            setTimeout(() => window.location.href = 'Dashboard.html', 2000);
        } catch (error) {
            errorMessageDiv.textContent = `Error: ${error.message}`;
            errorMessageDiv.style.display = 'block';
            submitButton.disabled = false;
            submitButton.textContent = 'Publish Property';
        }
    });
});