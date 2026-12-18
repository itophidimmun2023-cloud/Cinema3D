import {
  Auditorium,
  AuditoriumDimensions,
  AuditoriumSeatConfig,
  Cinema,
  Coupon,
  FoodItem,
  Movie,
  PlatformSettings,
  Review,
  SeatCategory,
  Show,
} from '../shared/types.ts';

export function buildAuditoriumSeats(dims: AuditoriumDimensions): AuditoriumSeatConfig[] {
  const seats: AuditoriumSeatConfig[] = [];
  const rowLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const aisleGap = 1.35;

  const totalAisles = dims.aisleAfterColumns.length;
  const totalWidthSpan =
    (dims.seatsPerRow - 1) * dims.seatSpacing + totalAisles * aisleGap;

  for (let r = 0; r < dims.rows; r++) {
    const rowLabel = rowLetters[r] || `R${r + 1}`;
    const z = dims.screenZ + 5.8 + r * dims.rowSpacing;
    const y = 0.25 + r * dims.tierRise;

    let category: SeatCategory = 'Standard';
    let priceNpr = 450;

    if (r === 0) {
      category = 'Standard';
      priceNpr = 400;
    } else if (r >= 1 && r <= 3) {
      category = 'Standard';
      priceNpr = 450;
    } else if (r >= 4 && r <= 7) {
      category = 'Premium';
      priceNpr = 680;
    } else if (r >= 8 && r <= dims.rows - 3) {
      category = 'VIP';
      priceNpr = 950;
    } else if (r === dims.rows - 2) {
      category = 'Recliner';
      priceNpr = 1250;
    } else if (r === dims.rows - 1) {
      category = 'Couple';
      priceNpr = 1550;
    }

    for (let c = 0; c < dims.seatsPerRow; c++) {
      const seatNumber = c + 1;
      const aisleCountBefore = dims.aisleAfterColumns.filter((a) => c >= a).length;
      const rawX = c * dims.seatSpacing + aisleCountBefore * aisleGap - totalWidthSpan / 2;

      const normX = rawX / (totalWidthSpan / 2 || 1);
      const curveOffsetZ = -(normX * normX) * 0.55;

      let finalCategory: SeatCategory = category;
      let finalPrice = priceNpr;
      if (r === 2 && (c === 0 || c === dims.seatsPerRow - 1)) {
        finalCategory = 'Accessible';
        finalPrice = 400;
      }

      seats.push({
        id: `${rowLabel}${seatNumber}`,
        rowLabel,
        rowIndex: r,
        seatNumber,
        colIndex: c,
        category: finalCategory,
        priceNpr: finalPrice,
        x: Number(rawX.toFixed(3)),
        y: Number(y.toFixed(3)),
        z: Number((z + curveOffsetZ).toFixed(3)),
        isAisleLeft: dims.aisleAfterColumns.includes(c),
        isAisleRight: dims.aisleAfterColumns.includes(c + 1),
        isCouplePrimary: finalCategory === 'Couple' && c % 2 === 0,
      });
    }
  }
  return seats;
}

export function getLocalDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function createSeedData(): {
  movies: Movie[];
  cinemas: Cinema[];
  auditoriums: Auditorium[];
  shows: Show[];
  foodItems: FoodItem[];
  coupons: Coupon[];
  reviews: Review[];
  settings: PlatformSettings;
} {
  const heroBackdrop = '/src/assets/images/hero_cinema_auditorium_1797525920700.jpg';

  const movies: Movie[] = [
    {
      id: 'mov-purna-sarangi',
      title: 'Purna Bahadur Ko Sarangi',
      slug: 'purna-bahadur-ko-sarangi',
      status: 'now_showing',
      genre: ['Drama', 'Musical', 'Family'],
      language: 'Nepali',
      durationMinutes: 152,
      rating: 'U',
      imdbScore: 8.9,
      releaseDate: '2026-11-14',
      director: 'Saroj Poudel',
      cast: [
        { name: 'Bijay Baral', role: 'Purna Bahadur' },
        { name: 'Prakash Saput', role: 'Kamal' },
        { name: 'Anjana Baraili', role: 'Batuli' },
        { name: 'Mukun Bhusal', role: 'Birendra' },
      ],
      description:
        'A deeply moving Nepali musical drama following Purna Bahadur, a humble Gandharva sarangi musician who sacrifices everything so his son can dream beyond tradition.',
      posterUrl: 'https://i.ytimg.com/vi/ezVWwTbDyjE/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/ezVWwTbDyjE/hqdefault.jpg',
      trailerUrl: 'https://www.youtube.com/embed/ezVWwTbDyjE',
      formats: ['Dolby Atmos', '2D Digital'],
      featured: true,
      accentColor: '#D97706',
    },
    {
      id: 'mov-jaari',
      title: 'Jaari',
      slug: 'jaari',
      status: 'now_showing',
      genre: ['Cultural Drama', 'Romance'],
      language: 'Nepali',
      durationMinutes: 138,
      rating: 'PG',
      imdbScore: 8.5,
      releaseDate: '2026-11-28',
      director: 'Upendra Subba',
      cast: [
        { name: 'Dayahang Rai', role: 'Namsang' },
        { name: 'Miruna Magar', role: 'Hangma' },
        { name: 'Bijay Baral', role: 'Kancha' },
        { name: 'Prem Subba', role: 'Village Elder' },
      ],
      description:
        'Set amidst the scenic hills of eastern Nepal, Jaari portrays Limbu heritage, pride, and love as a husband strives to win back his estranged wife and dignity.',
      posterUrl: 'https://i.ytimg.com/vi/5O3K8JXch1E/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/5O3K8JXch1E/hqdefault.jpg',
      trailerUrl: 'https://www.youtube.com/embed/5O3K8JXch1E',
      formats: ['Dolby Atmos', '2D Digital'],
      featured: true,
      accentColor: '#10B981',
    },
    {
      id: 'mov-kabaddi-4',
      title: 'Kabaddi 4: The Final Match',
      slug: 'kabaddi-4',
      status: 'now_showing',
      genre: ['Comedy', 'Romance', 'Drama'],
      language: 'Nepali',
      durationMinutes: 145,
      rating: 'PG',
      imdbScore: 8.3,
      releaseDate: '2026-12-01',
      director: 'Ram Babu Gurung',
      cast: [
        { name: 'Dayahang Rai', role: 'Kaji' },
        { name: 'Saugat Malla', role: 'Bam Kaji' },
        { name: 'Miruna Magar', role: 'Shanti' },
        { name: 'Buddhi Tamang', role: 'Chhantyal' },
      ],
      description:
        'Kaji makes a vow to become a monk after heartbreak in Mustang—until a spirited new schoolteacher arrives and sparks chaos between rival suitors.',
      posterUrl: 'https://i.ytimg.com/vi/PR97i5ODK50/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/PR97i5ODK50/hqdefault.jpg',
      trailerUrl: 'https://www.youtube.com/embed/PR97i5ODK50',
      formats: ['Dolby Atmos', '2D Digital'],
      featured: true,
      accentColor: '#F59E0B',
    },
    {
      id: 'mov-behuli-meghauli',
      title: 'Behuli From Meghauli',
      slug: 'behuli-from-meghauli',
      status: 'now_showing',
      genre: ['Comedy', 'Drama'],
      language: 'Nepali',
      durationMinutes: 140,
      rating: 'U',
      imdbScore: 8.1,
      releaseDate: '2026-12-04',
      director: 'Sajan Kafle & Aakash Baral',
      cast: [
        { name: 'Swastima Khadka', role: 'Bindu' },
        { name: 'Nischal Basnet', role: 'Suman' },
        { name: 'Bijay Baral', role: 'Madan' },
      ],
      description:
        'A heartwarming family comedy from Chitwan where a young woman pushes back against relentless wedding matchmaking pressure while chasing her own life path.',
      posterUrl: 'https://i.ytimg.com/vi/FyBNdvgNPtM/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/FyBNdvgNPtM/hqdefault.jpg',
      trailerUrl: 'https://www.youtube.com/embed/FyBNdvgNPtM',
      formats: ['Dolby Atmos', '2D Digital'],
      accentColor: '#EC4899',
    },
    {
      id: 'mov-12-gaun',
      title: '12 Gaun',
      slug: '12-gaun',
      status: 'now_showing',
      genre: ['Action', 'Drama'],
      language: 'Nepali',
      durationMinutes: 148,
      rating: 'UA',
      imdbScore: 8.0,
      releaseDate: '2026-12-07',
      director: 'Biraj Bhatta',
      cast: [
        { name: 'Biraj Bhatta', role: 'Bikram' },
        { name: 'Samir Bhatta', role: 'Arjun' },
        { name: 'Sanisha Bhattarai', role: 'Kiran' },
      ],
      description:
        'High-octane Nepali action thriller following a father and son who stand up against a ruthless syndicate ruling twelve remote hill villages.',
      posterUrl: 'https://i.ytimg.com/vi/Tc0ZtDdNkX8/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/Tc0ZtDdNkX8/hqdefault.jpg',
      trailerUrl: 'https://www.youtube.com/embed/Tc0ZtDdNkX8',
      formats: ['Dolby Atmos', '4K Laser'],
      accentColor: '#EF4444',
    },
    {
      id: 'mov-dimaag-kharaab',
      title: 'Dimaag Kharaab',
      slug: 'dimaag-kharaab',
      status: 'now_showing',
      genre: ['Social Satire', 'Drama'],
      language: 'Nepali',
      durationMinutes: 144,
      rating: 'PG',
      imdbScore: 8.2,
      releaseDate: '2026-12-10',
      director: 'Nischal Basnet',
      cast: [
        { name: 'Dayahang Rai', role: 'Bhola' },
        { name: 'Khagendra Lamichhane', role: 'Shiva' },
        { name: 'Swastima Khadka', role: 'Sita' },
        { name: 'Arpan Thapa', role: 'Local Leader' },
      ],
      description:
        'A biting Nepali social drama about ordinary citizens who collide with local corruption and refuse to stay silent any longer.',
      posterUrl: 'https://i.ytimg.com/vi/GK0nL0wGiqA/hqdefault.jpg',
      backdropUrl: 'https://i.ytimg.com/vi/GK0nL0wGiqA/hqdefault.jpg',
      trailerUrl: 'https://www.youtube.com/embed/GK0nL0wGiqA',
      formats: ['Dolby Atmos', '2D Digital'],
      accentColor: '#8B5CF6',
    },
    {
      id: 'mov-unko-sweater',
      title: 'Unko Sweater',
      slug: 'unko-sweater',
      status: 'upcoming',
      genre: ['Romance', 'Musical'],
      language: 'Nepali',
      durationMinutes: 136,
      rating: 'U',
      imdbScore: 8.4,
      releaseDate: '2027-01-22',
      director: 'Nabin Chauhan',
      cast: [
        { name: 'Bipin Karki', role: 'Dharanidhar' },
        { name: 'Miruna Magar', role: 'Phool' },
      ],
      description:
        'A tender eastern-Nepal love story woven across misty Panchthar and Ilam tea hills, set to soulful acoustic folk melodies.',
      posterUrl: 'https://i.ytimg.com/vi/5O3K8JXch1E/hqdefault.jpg',
      backdropUrl: heroBackdrop,
      trailerUrl: 'https://www.youtube.com/embed/5O3K8JXch1E',
      formats: ['Dolby Atmos', '2D Digital'],
      accentColor: '#F59E0B',
    },
    {
      id: 'mov-sarangi-encore',
      title: 'Sarangi: Panchthar Special',
      slug: 'sarangi-panchthar-special',
      status: 'upcoming',
      genre: ['Drama', 'Musical'],
      language: 'Nepali',
      durationMinutes: 152,
      rating: 'U',
      imdbScore: 8.9,
      releaseDate: '2027-02-12',
      director: 'Saroj Poudel',
      cast: [
        { name: 'Bijay Baral', role: 'Purna Bahadur' },
        { name: 'Prakash Saput', role: 'Kamal' },
      ],
      description:
        'Special director-cut screening featuring live acoustic orchestral mastering at Phidim Cinema Hall, Panchthar.',
      posterUrl: 'https://i.ytimg.com/vi/ezVWwTbDyjE/hqdefault.jpg',
      backdropUrl: heroBackdrop,
      trailerUrl: 'https://www.youtube.com/embed/ezVWwTbDyjE',
      formats: ['Dolby Atmos'],
      accentColor: '#D97706',
    },
  ];

  const cinemas: Cinema[] = [
    {
      id: 'cin-phidim-hall',
      name: 'Phidim Cinema Hall',
      city: 'Phidim, Panchthar',
      address: 'Main Bazaar Road, Phidim Municipality-1, Panchthar, Koshi Province',
      facilities: [
        '4K Laser Projection',
        'Dolby Atmos Surround',
        'VIP Recliners & Couple Suites',
        'QR Express Entry',
      ],
      rating: 4.9,
      auditoriumIds: ['aud-phidim-main'],
      isDemoData: true,
    },
  ];

  const mainDims: AuditoriumDimensions = {
    width: 24,
    depth: 26,
    height: 12.6,
    screenWidth: 15.6,
    screenHeight: 8.775,
    screenZ: -11.2,
    screenCenterY: 6.55,
    screenCurve: 1.15,
    tierRise: 0.25,
    rowSpacing: 1.28,
    seatSpacing: 0.98,
    rows: 12,
    seatsPerRow: 16,
    aisleAfterColumns: [4, 12],
  };

  const auditoriums: Auditorium[] = [
    {
      id: 'aud-phidim-main',
      cinemaId: 'cin-phidim-hall',
      name: 'Phidim Cinema Hall',
      screenType: 'Dolby Atmos',
      dimensions: mainDims,
      seats: buildAuditoriumSeats(mainDims),
    },
  ];

  const dates = [getLocalDateOffset(0), getLocalDateOffset(1), getLocalDateOffset(2)];
  const times = [
    { start: '11:15', end: '14:00' },
    { start: '14:30', end: '17:15' },
    { start: '17:45', end: '20:30' },
    { start: '20:45', end: '23:30' },
  ];

  const nowShowingMovies = movies.filter((m) => m.status === 'now_showing');
  const shows: Show[] = [];

  dates.forEach((date, dIdx) => {
    nowShowingMovies.forEach((movie, mIdx) => {
      const aud = auditoriums[0];
      const slot = times[(mIdx + dIdx) % times.length];
      const slot2 = times[(mIdx + dIdx + 2) % times.length];
      const chosenSlots = mIdx < 3 ? [slot, slot2] : [slot];

      chosenSlots.forEach((t, sIdx) => {
        const bookedPool = [
          'C6', 'D7', 'D8', 'E5', 'E6', 'E9', 'F7', 'F8', 'F10', 'G6', 'G7', 'G11', 'H8', 'H9', 'I10', 'J7',
        ];
        const bookedSeats = bookedPool.filter((_, idx) => (idx + mIdx + sIdx) % 2 === 0 || idx < 6);
        shows.push({
          id: `show-${movie.id}-${aud.id}-${date}-${t.start.replace(':', '')}`,
          movieId: movie.id,
          cinemaId: aud.cinemaId,
          auditoriumId: aud.id,
          date,
          startTime: t.start,
          endTime: t.end,
          format: movie.formats[0] || 'Dolby Atmos',
          language: movie.language,
          basePriceNpr: 450,
          bookedSeats,
          lockedSeats: [],
          bookingOpen: true,
        });
      });
    });
  });

  const foodItems: FoodItem[] = [
    {
      id: 'food-popcorn-caramel',
      name: 'Caramel Kettle Popcorn',
      category: 'Popcorn',
      description: 'Large gourmet kettle-glazed caramel popcorn.',
      priceNpr: 340,
      calories: '540 kcal',
      available: true,
    },
    {
      id: 'food-popcorn-butter',
      name: 'Classic Cinema Butter (L)',
      category: 'Popcorn',
      description: 'Freshly popped golden corn with warm cultured butter.',
      priceNpr: 260,
      calories: '480 kcal',
      available: true,
    },
    {
      id: 'food-snack-momo',
      name: 'Steamed Himalayan Chicken Momo',
      category: 'Snacks',
      description: '8 pcs hot steamed dumplings with spicy Panchthar tomato achar.',
      priceNpr: 280,
      calories: '430 kcal',
      available: true,
    },
    {
      id: 'food-snack-nachos',
      name: 'Cheese & Salsa Nachos',
      category: 'Snacks',
      description: 'Crisp tortilla chips with warm aged cheddar & salsa.',
      priceNpr: 320,
      calories: '460 kcal',
      available: true,
    },
    {
      id: 'food-drink-ilam-tea',
      name: 'Ilam Green Iced Peach Tea',
      category: 'Soft Drinks',
      description: 'Refreshing chilled eastern-Nepal Orthodox tea over ice.',
      priceNpr: 180,
      calories: '95 kcal',
      available: true,
    },
    {
      id: 'food-drink-cola',
      name: 'Pepsi Black Zero (600ml)',
      category: 'Soft Drinks',
      description: 'Ice-cold fountain pour with crushed ice.',
      priceNpr: 150,
      calories: '0 kcal',
      available: true,
    },
    {
      id: 'food-combo-phidim',
      name: 'Phidim Family Combo',
      category: 'Combos',
      description: '1 Jumbo Butter Popcorn + 2 Soft Drinks + Hot Momo Platter.',
      priceNpr: 690,
      calories: '1120 kcal',
      available: true,
    },
    {
      id: 'food-combo-vip',
      name: 'VIP Recliner Feast',
      category: 'Combos',
      description: 'Caramel Popcorn + Cheese Nachos + 2 Ilam Iced Teas.',
      priceNpr: 920,
      calories: '1240 kcal',
      available: true,
    },
    {
      id: 'food-other-water',
      name: 'Himalayan Spring Water',
      category: 'Other Items',
      description: 'Chilled 500ml natural mineral water.',
      priceNpr: 60,
      calories: '0 kcal',
      available: true,
    },
    {
      id: 'food-other-masala-chiya',
      name: 'Spiced Nepali Masala Chiya',
      category: 'Other Items',
      description: 'Warm cardamom & ginger milk tea brewed fresh.',
      priceNpr: 100,
      calories: '110 kcal',
      available: true,
    },
  ];

  const coupons: Coupon[] = [
    {
      code: 'PHIDIM15',
      discountType: 'percent',
      discountValue: 15,
      maxDiscountNpr: 400,
      minSpendNpr: 600,
      active: true,
      description: '15% off on Phidim Cinema Hall bookings up to NPR 400',
    },
    {
      code: 'PANCHTHAR200',
      discountType: 'flat',
      discountValue: 200,
      minSpendNpr: 1000,
      active: true,
      description: 'Flat NPR 200 off orders above NPR 1,000',
    },
  ];

  const reviews: Review[] = [
    {
      id: 'rev-1',
      movieId: 'mov-purna-sarangi',
      userId: 'demo-user-1',
      userName: 'Suman Limbu',
      rating: 5,
      comment: 'Watched Purna Bahadur Ko Sarangi at Phidim Cinema Hall—crystal-clear sound from Row G and deeply moving!',
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'rev-2',
      movieId: 'mov-jaari',
      userId: 'demo-user-2',
      userName: 'Anisha Angdembe',
      rating: 5,
      comment: 'Jaari in Panchthar feels right at home. Loving the 3D seat preview before booking.',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ];

  const settings: PlatformSettings = {
    cashAtCounterEnabled: true,
    seatLockTimeoutSeconds: Number(process.env.SEAT_LOCK_TIMEOUT_SECONDS || 300),
    taxRatePercent: 13,
    convenienceFeePerTicketNpr: 35,
  };

  return {
    movies,
    cinemas,
    auditoriums,
    shows,
    foodItems,
    coupons,
    reviews,
    settings,
  };
}
