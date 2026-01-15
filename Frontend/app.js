const form  = document.getElementById('searchForm');
const input = document.getElementById('placeInput');
const list  = document.getElementById('resultList');

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const val = input.value.trim().toLowerCase();
  [...list.children].forEach(li =>
    li.style.display = li.textContent.toLowerCase().includes(val) ? '' : 'none'
  );
});