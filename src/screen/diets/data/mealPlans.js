// Recommended meals for the My Plan screen, keyed by plan (see mealPlanKey in utils/nutrition).
// Each meal: { name, calories, protein, carbs, fat, image }. Names double as ids for likes/hides.

const img = {
  oatmeal: require('../../../assets/oatmeal.jpg'),
  yogurt: require('../../../assets/yogurt.jpg'),
  omelette: require('../../../assets/omelette.jpg'),
  chickenSalad: require('../../../assets/chicken_salad.jpg'),
  tuna: require('../../../assets/tuna.jpg'),
  quinoa: require('../../../assets/quinoa.jpg'),
  salmon: require('../../../assets/salmon.jpg'),
  turkey: require('../../../assets/turkey.jpg'),
  beefStirfry: require('../../../assets/beef_stirfry.jpg'),
  appleAlmond: require('../../../assets/apple_almond.jpg'),
  cottageCheese: require('../../../assets/cottage_cheese.jpg'),
  carrotsHummus: require('../../../assets/carrots_hummus.jpg'),
  pizza: require('../../../assets/pizza.jpg'),
  iceCream: require('../../../assets/ice_cream.jpg'),
  cookie: require('../../../assets/cookie.jpg'),
  proteinPancakes: require('../../../assets/protein_pancakes.jpg'),
  eggsToast: require('../../../assets/eggs_toast.jpg'),
  smoothieBowl: require('../../../assets/smoothie_bowl.jpg'),
  chickenRice: require('../../../assets/chicken_rice.jpg'),
  turkeySandwich: require('../../../assets/turkey_sandwich.jpg'),
  steakPotatoes: require('../../../assets/steak_potatoes.jpg'),
  salmonRice: require('../../../assets/salmon_rice.jpg'),
  porkPasta: require('../../../assets/pork_pasta.jpg'),
  proteinShake: require('../../../assets/protein_shake.jpg'),
  yogurtGranola: require('../../../assets/yogurt_granola.jpg'),
  pbSandwich: require('../../../assets/pb_sandwich.jpg'),
  burgerFries: require('../../../assets/burger_fries.jpg'),
  milkshake: require('../../../assets/milkshake.jpg'),
  chocolateCake: require('../../../assets/chocolate_cake.jpg'),
  avocadoToast: require('../../../assets/avocado_toast.jpg'),
  breakfastBurrito: require('../../../assets/breakfast_burrito.jpg'),
  mediterraneanSalad: require('../../../assets/mediterranean_salad.jpg'),
  soupSandwich: require('../../../assets/soup_sandwich.jpg'),
  pastaPrimavera: require('../../../assets/pasta_primavera.jpg'),
  fishQuinoa: require('../../../assets/fish_quinoa.jpg'),
  chickenVegetables: require('../../../assets/chicken_vegetables.jpg'),
  vegetarianCurry: require('../../../assets/vegetarian_curry.jpg'),
  mixedNuts: require('../../../assets/mixed_nuts.jpg'),
  fruitYogurt: require('../../../assets/fruit_yogurt.jpg'),
  darkChocolate: require('../../../assets/dark_chocolate.jpg'),
  sushi: require('../../../assets/sushi.jpg'),
  gelato: require('../../../assets/gelato.jpg'),
  wineCheese: require('../../../assets/wine_cheese.jpg'),
};

const meal = (name, calories, protein, carbs, fat, image) => ({ name, calories, protein, carbs, fat, image });

export const MEAL_PLANS = {
  weight_loss: {
    breakfast: [
      meal('Oatmeal with berries', 250, 8, 45, 5, img.oatmeal),
      meal('Greek yogurt with nuts', 200, 15, 20, 8, img.yogurt),
      meal('Egg white omelette', 180, 20, 5, 8, img.omelette),
    ],
    lunch: [
      meal('Grilled chicken salad', 300, 35, 15, 12, img.chickenSalad),
      meal('Tuna with vegetables', 280, 30, 20, 10, img.tuna),
      meal('Quinoa bowl', 320, 12, 55, 8, img.quinoa),
    ],
    dinner: [
      meal('Salmon with asparagus', 350, 40, 10, 18, img.salmon),
      meal('Turkey with sweet potato', 380, 35, 45, 12, img.turkey),
      meal('Lean beef stir-fry', 320, 38, 25, 10, img.beefStirfry),
    ],
    snacks: [
      meal('Apple with almond butter', 150, 4, 20, 8, img.appleAlmond),
      meal('Cottage cheese', 120, 14, 8, 5, img.cottageCheese),
      meal('Carrot sticks with hummus', 100, 3, 15, 4, img.carrotsHummus),
    ],
    cheat_day: [
      meal('Pizza slice', 285, 12, 35, 12, img.pizza),
      meal('Ice cream cone', 200, 4, 30, 8, img.iceCream),
      meal('Chocolate chip cookie', 150, 2, 20, 7, img.cookie),
    ],
  },
  muscle_gain: {
    breakfast: [
      meal('Protein pancakes', 450, 25, 60, 15, img.proteinPancakes),
      meal('Eggs with toast', 380, 22, 45, 18, img.eggsToast),
      meal('Protein smoothie bowl', 420, 28, 55, 12, img.smoothieBowl),
    ],
    lunch: [
      meal('Chicken rice bowl', 550, 45, 70, 15, img.chickenRice),
      meal('Turkey sandwich', 480, 35, 55, 18, img.turkeySandwich),
      meal('Beef stir-fry', 520, 42, 65, 16, img.beefStirfry),
    ],
    dinner: [
      meal('Steak with potatoes', 600, 50, 55, 25, img.steakPotatoes),
      meal('Salmon with rice', 580, 45, 60, 22, img.salmonRice),
      meal('Pork chops with pasta', 620, 48, 70, 20, img.porkPasta),
    ],
    snacks: [
      meal('Protein shake', 200, 25, 15, 5, img.proteinShake),
      meal('Greek yogurt with granola', 250, 18, 30, 8, img.yogurtGranola),
      meal('Peanut butter sandwich', 280, 12, 35, 12, img.pbSandwich),
    ],
    cheat_day: [
      meal('Burger with fries', 800, 35, 85, 35, img.burgerFries),
      meal('Milkshake', 400, 8, 60, 15, img.milkshake),
      meal('Chocolate cake', 350, 6, 45, 18, img.chocolateCake),
    ],
  },
  maintenance: {
    breakfast: [
      meal('Avocado toast', 320, 12, 40, 16, img.avocadoToast),
      meal('Smoothie bowl', 280, 15, 45, 8, img.smoothieBowl),
      meal('Breakfast burrito', 350, 18, 35, 18, img.breakfastBurrito),
    ],
    lunch: [
      meal('Mediterranean salad', 380, 20, 45, 18, img.mediterraneanSalad),
      meal('Soup and sandwich', 420, 25, 50, 16, img.soupSandwich),
      meal('Pasta primavera', 450, 15, 65, 14, img.pastaPrimavera),
    ],
    dinner: [
      meal('Grilled fish with quinoa', 480, 35, 55, 18, img.fishQuinoa),
      meal('Chicken with vegetables', 420, 38, 40, 16, img.chickenVegetables),
      meal('Vegetarian curry', 450, 18, 60, 16, img.vegetarianCurry),
    ],
    snacks: [
      meal('Mixed nuts', 180, 6, 8, 16, img.mixedNuts),
      meal('Fruit and yogurt', 150, 8, 25, 4, img.fruitYogurt),
      meal('Dark chocolate', 120, 2, 15, 8, img.darkChocolate),
    ],
    cheat_day: [
      meal('Sushi roll', 250, 8, 45, 6, img.sushi),
      meal('Gelato', 180, 4, 25, 8, img.gelato),
      meal('Wine and cheese', 200, 6, 8, 12, img.wineCheese),
    ],
  },
  vegetarian: {
    breakfast: [
      meal('Greek yogurt with nuts', 200, 15, 20, 8, img.yogurt),
      meal('Veggie omelette', 260, 20, 8, 16, img.omelette),
      meal('Protein pancakes', 450, 25, 60, 15, img.proteinPancakes),
    ],
    lunch: [
      meal('Mediterranean salad with feta', 380, 16, 40, 18, img.mediterraneanSalad),
      meal('Quinoa bowl', 320, 12, 55, 8, img.quinoa),
      meal('Pasta primavera', 450, 15, 65, 14, img.pastaPrimavera),
    ],
    dinner: [
      meal('Vegetarian curry', 450, 18, 60, 16, img.vegetarianCurry),
      meal('Egg and avocado toast', 380, 18, 35, 20, img.avocadoToast),
      meal('Veggie breakfast burrito', 420, 20, 50, 16, img.breakfastBurrito),
    ],
    snacks: [
      meal('Cottage cheese', 120, 14, 8, 5, img.cottageCheese),
      meal('Fruit and yogurt', 150, 8, 25, 4, img.fruitYogurt),
      meal('Greek yogurt with granola', 250, 18, 30, 8, img.yogurtGranola),
    ],
    cheat_day: [
      meal('Pizza slice', 285, 12, 35, 12, img.pizza),
      meal('Gelato', 180, 4, 25, 8, img.gelato),
      meal('Chocolate cake', 350, 6, 45, 18, img.chocolateCake),
    ],
  },
  vegan: {
    breakfast: [
      meal('Oatmeal with berries', 250, 8, 45, 5, img.oatmeal),
      meal('Smoothie bowl', 280, 10, 50, 6, img.smoothieBowl),
      meal('Avocado toast', 320, 9, 40, 16, img.avocadoToast),
    ],
    lunch: [
      meal('Quinoa bowl', 320, 12, 55, 8, img.quinoa),
      meal('Mediterranean salad (no feta)', 330, 10, 42, 15, img.mediterraneanSalad),
      meal('Veggie pasta primavera', 420, 13, 68, 10, img.pastaPrimavera),
    ],
    dinner: [
      meal('Chickpea vegetable curry', 450, 16, 62, 15, img.vegetarianCurry),
      meal('Tofu quinoa bowl', 430, 24, 50, 14, img.quinoa),
    ],
    snacks: [
      meal('Carrot sticks with hummus', 100, 3, 15, 4, img.carrotsHummus),
      meal('Mixed nuts', 180, 6, 8, 16, img.mixedNuts),
      meal('Apple with almond butter', 150, 4, 20, 8, img.appleAlmond),
    ],
    cheat_day: [
      meal('Veggie sushi roll', 230, 6, 45, 4, img.sushi),
      meal('Dark chocolate', 120, 2, 15, 8, img.darkChocolate),
    ],
  },
  keto: {
    breakfast: [
      meal('Cheese omelette', 320, 22, 3, 25, img.omelette),
      meal('Greek yogurt with nuts', 220, 15, 8, 15, img.yogurt),
    ],
    lunch: [
      meal('Grilled chicken salad', 380, 35, 8, 24, img.chickenSalad),
      meal('Tuna with vegetables', 300, 30, 6, 18, img.tuna),
    ],
    dinner: [
      meal('Salmon with asparagus', 450, 40, 6, 30, img.salmon),
      meal('Chicken with vegetables', 420, 40, 10, 24, img.chickenVegetables),
      meal('Beef and veggie stir-fry', 430, 38, 10, 26, img.beefStirfry),
    ],
    snacks: [
      meal('Mixed nuts', 180, 6, 6, 16, img.mixedNuts),
      meal('Cottage cheese', 120, 14, 4, 5, img.cottageCheese),
      meal('Dark chocolate (85%)', 110, 2, 6, 9, img.darkChocolate),
    ],
    cheat_day: [
      meal('Pizza slice', 285, 12, 35, 12, img.pizza),
      meal('Burger with fries', 800, 35, 85, 35, img.burgerFries),
    ],
  },
};

export const getMealPlan = (key) => MEAL_PLANS[key] || MEAL_PLANS.maintenance;
