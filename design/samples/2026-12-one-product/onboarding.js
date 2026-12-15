// shared.js dispatches this event only after the parent confirms the choice.
document.querySelectorAll('#profile [data-next]').forEach(button => {
  button.addEventListener('preview-confirm', () => {
    // The destination describes the outcome. Leave a clean review step on Back.
    document.querySelector('#profile > .announcement')?.remove();
    location.hash = button.dataset.next;
  });
});
