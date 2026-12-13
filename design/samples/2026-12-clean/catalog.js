(() => {
 const options=[
 [
  "Phone lesson",
  "How much of the path should stay visible?",
  "Both layouts keep the number line and support on screen at 390 × 844. With the path folded, a learner can still open all six steps.",
  "Collapsed",
  "lesson",
  "Expanded",
  "lesson-full",
  "lesson.html",
  "lesson.html?path=full"
 ],
 [
  "Canvas",
  "Which colours feel like Aivo?",
  "Both use violet for Start. Compare the cool canvas and dark violet ink with the warmer cream page and forest ink.",
  "Cool white",
  "home",
  "Cream",
  "home-warm",
  "home.html",
  "home.html?palette=warm"
 ],
 [
  "Learner type",
  "One family or a rounder style?",
  "Compare the same lesson title, labels and action in Inter and in the Fredoka and Nunito pairing.",
  "Inter",
  "home",
  "Fredoka + Nunito",
  "home-round",
  "home.html",
  "home.html?type=round"
 ],
 [
  "Adult action",
  "Where should violet appear?",
  "Compare View progress in ink and violet. Both buttons have white text and leave the practice bars readable in monochrome.",
  "Ink",
  "parent",
  "Violet",
  "parent-violet",
  "parent.html",
  "parent.html?action=violet"
 ],
 [
  "Reading options",
  "What helps a learner focus?",
  "Try the quieter Home without illustrations or shadows, then compare the more widely spaced Atkinson Hyperlegible type. Both settings can be combined.",
  "Low stimulation",
  "home-calm",
  "Atkinson",
  "home-readable",
  "home.html?calm=1",
  "home.html?type=readable"
 ]
];
 const buttons=document.querySelectorAll('[data-option]')
 function show(n) {
  const option=options[n]
  buttons.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.option)===n))
  document.querySelector('.caption h2').textContent=option[1]
  document.querySelector('.caption p').textContent=option[2]
  document.querySelectorAll('.mobile-view').forEach((a,i)=>{
   a.href=option[7+i]
   const name=option[3+2*i]
   a.querySelector('span').firstChild.textContent=name+' '
   const img=a.querySelector('img')
   img.src='shots/'+option[4+2*i]+'-390.png'
   img.alt=option[0]+' · '+name
  })
 }
 buttons.forEach(b=>b.addEventListener('click',()=>show(Number(b.dataset.option))))
})()
