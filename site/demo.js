// Made-up rescuers and animals. No real person, shelter or listing.
const mk = (rid, list) => list.map((r, i) => {
  const [name, species, age_months, sex, fixed, breed, coat, health, waited, note] = r;
  const size = ['pit_type', 'husky_working', 'retriever'].includes(breed) ? 'large' : species === 'cat' || breed === 'small_toy' ? 'small' : 'medium', fur = breed === 'other_purebred' || breed === 'retriever' ? 'medium' : 'short';
  const vet = age_months < 3 || waited < 10 ? 'no' : 'yes';
  return { id: `${rid}-${i}`, name, species, age_months, sex, fixed, breed, coat, health, size, fur, vaccinated: vet, dewormed: vet, photos: 1 + (i * 3 + name.length) % 5, waited, note, cost: species === 'dog' ? 5 : 2.5 };
});
const f = 'female', m = 'male', y = 'yes', n = 'no', mix = 'mixed_or_local', ok = 'healthy', ill = 'sick_or_injured';
export const DEMO = [
  { id: 'tepi', name: 'Tepi Sungai Dogs', place: 'Hulu Langat', verified: true, cash: 640, usual: 13, gone90: 11, animals: mk('tepi', [
    ['Bruno', 'dog', 84, m, y, 'pit_type', 'brown_tan', ok, 212, 'Leans on people. Prefers one friend at a time.'],
    ['Hitam', 'dog', 48, m, y, mix, 'black', ok, 140, 'Knows sit, paw and the sound of the fridge.'],
    ['Mak Cik', 'dog', 120, f, y, mix, 'brown_tan', ok, 96, 'Ten years old. Naps, then supervises.'],
    ['Rusty', 'dog', 30, m, n, 'shepherd_herding', 'patterned', ok, 41, 'Needs a yard and a job.'],
    ['Tompok', 'dog', 14, f, y, mix, 'white', ok, 33, 'Follows the food trolley home.'],
    ['Jaga', 'dog', 60, m, y, 'husky_working', 'black', ok, 75, 'Guards the gate from leaves.'],
    ['Kaki', 'dog', 36, f, y, mix, 'brown_tan', ill, 58, 'Three legs, full speed.'],
    ['Susu', 'dog', 4, f, n, mix, 'white', ok, 12, 'Still learning stairs.'],
    ['Milo', 'dog', 5, m, n, 'retriever', 'brown_tan', ok, 9, 'Carries his own bowl.'],
    ['Belang', 'dog', 24, m, n, mix, 'patterned', ok, 20, 'Half one colour, half another, all dog.'],
    ['Teh', 'dog', 9, f, n, 'small_toy', 'brown_tan', ok, 15, 'Small, loud, loyal.'],
    ['Lorong', 'dog', 18, m, n, 'hound', 'patterned', ok, 27, 'Nose first, always.'],
  ]) },
  { id: 'blokc', name: 'Blok C Cats', place: 'Cheras', verified: true, cash: 780, usual: 16, gone90: 18, animals: mk('blokc', [
    ['Oyen', 'cat', 26, m, y, mix, 'orange', ok, 64, 'Every block has one. This one is available.'],
    ['Kelabu', 'cat', 90, f, y, mix, 'grey', ok, 131, 'Lap only, no small talk.'],
    ['Arang', 'cat', 40, m, y, mix, 'black', ok, 118, 'Appears when you open tuna.'],
    ['Comot', 'cat', 20, f, y, mix, 'patterned', ill, 52, 'One eye, misses nothing.'],
    ['Putih', 'cat', 30, f, y, mix, 'white', ok, 47, 'Deaf and very cuddly.'],
    ['Lada', 'cat', 7, f, n, mix, 'patterned', ok, 22, 'Climbs curtains, regrets it.'],
    ['Garam', 'cat', 7, m, n, mix, 'white', ok, 22, "Lada's brother."],
    ['Kunyit', 'cat', 3, f, n, mix, 'orange', ok, 16, 'Purrs before you touch her.'],
    ['Halia', 'cat', 2, f, n, mix, 'patterned', ok, 11, 'Two months old, one volume.'],
    ['Serai', 'cat', 2, m, n, mix, 'grey', ok, 11, 'Sleeps in the sink.'],
    ['Bunga', 'cat', 14, f, y, 'other_purebred', 'brown_tan', ok, 8, 'Blue eyes, long opinions.'],
    ['Abu', 'cat', 60, m, y, mix, 'grey', ok, 83, 'Retired street boss.'],
    ['Nila', 'cat', 11, f, n, mix, 'black', ok, 19, 'Follows you to the lift.'],
    ['Tiga', 'cat', 28, f, y, mix, 'patterned', ok, 70, 'Three colours, three moods.'],
  ]) },
  { id: 'senja', name: 'Senja Senior Dogs', place: 'Ipoh', verified: true, cash: 900, usual: 9, gone90: 3, animals: mk('senja', [
    ['Datuk', 'dog', 144, m, y, mix, 'brown_tan', ok, 260, 'Twelve years old. Walks slowly, arrives anyway.'],
    ['Nenek', 'dog', 132, f, y, 'small_toy', 'white', ill, 175, 'Heart tablets hidden in chicken.'],
    ['Panglima', 'dog', 108, m, y, 'husky_working', 'black', ok, 190, 'Big dog, small bark.'],
    ['Seri', 'dog', 120, f, y, 'retriever', 'brown_tan', ok, 45, 'Her family moved abroad.'],
    ['Pak Long', 'dog', 126, m, y, mix, 'black', ok, 320, 'Has outlasted four volunteers.'],
    ['Melati', 'dog', 96, f, y, 'shepherd_herding', 'patterned', ok, 88, 'Checks everyone is indoors.'],
    ['Bintang', 'dog', 100, f, y, mix, 'white', ok, 61, 'Waits by the gate at five.'],
    ['Tuah', 'dog', 110, m, y, 'pit_type', 'grey', ok, 230, 'Snores through storms.'],
  ]) },
  { id: 'baru', name: 'Rumah Kecil', place: 'Butterworth', verified: false, cash: 260, usual: '', gone90: '', animals: mk('baru', [
    ['Coco', 'dog', 3, f, n, mix, 'brown_tan', ok, 8, 'First of three found behind a shop.'],
    ['Kaya', 'dog', 3, f, n, mix, 'patterned', ok, 8, 'Second of three.'],
    ['Roti', 'dog', 3, m, n, mix, 'white', ok, 8, 'Third, and the loudest.'],
    ['Mimi', 'cat', 16, f, y, mix, 'patterned', ok, 36, 'Came with her own blanket.'],
    ['Sambal', 'cat', 8, m, n, mix, 'orange', ok, 25, 'Exactly like the name.'],
  ]) },
];
