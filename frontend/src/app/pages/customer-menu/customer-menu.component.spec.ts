import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { CustomerMenuComponent } from './customer-menu.component';
import { MenuService } from '../../services/menu.service';
import { ReviewService } from '../../services/review.service';
import { AnalyticsService } from '../../services/analytics.service';
import { FavoriteService } from '../../services/favorite.service';
import { CartService } from '../../services/cart.service';
import { MenuItem } from '../../models/menu-item.model';
import { PopularDishesResponse } from '../../models/analytics.model';
import { FavoriteItem } from '../../models/favorite.model';

describe('CustomerMenuComponent popular dishes', () => {
  let fixture: ComponentFixture<CustomerMenuComponent>;
  let component: CustomerMenuComponent;
  let cart: CartService;
  let analyticsService: jasmine.SpyObj<AnalyticsService>;
  let favoriteService: jasmine.SpyObj<FavoriteService>;

  const menuItem: MenuItem = {
    _id: '111111111111111111111111',
    name: 'Butter Chicken',
    category: 'Mains',
    description: 'Creamy tomato gravy',
    price: 200,
    image: '/butter-chicken.png',
    available: true
  };

  const favorite: FavoriteItem = {
    _id: '777777777777777777777777',
    menuItem: menuItem._id,
    name: menuItem.name,
    category: menuItem.category,
    price: menuItem.price,
    image: menuItem.image,
    createdAt: '2026-12-18T10:00:00.000Z'
  };

  const popular: PopularDishesResponse = {
    range: { days: 30, from: '2026-11-19', to: '2026-12-18' },
    dishes: [
      {
        menuItem: menuItem._id,
        name: menuItem.name,
        category: menuItem.category,
        image: menuItem.image,
        price: menuItem.price,
        quantity: 18,
        revenue: 3600,
        orders: 12
      },
      {
        menuItem: '222222222222222222222222',
        name: 'Removed dish',
        category: 'Mains',
        image: null,
        price: 100,
        quantity: 99,
        revenue: 9900,
        orders: 50
      }
    ]
  };

  beforeEach(async () => {
    analyticsService = jasmine.createSpyObj<AnalyticsService>('AnalyticsService', [
      'getAnalytics',
      'getPopularDishes'
    ]);
    analyticsService.getPopularDishes.and.returnValue(of(popular));

    const menuService = jasmine.createSpyObj<MenuService>('MenuService', ['getMenuItems', 'getCategories']);
    menuService.getMenuItems.and.returnValue(of([menuItem]));
    menuService.getCategories.and.returnValue(of(['Mains']));
    const reviewService = jasmine.createSpyObj<ReviewService>('ReviewService', [
      'getSummaries',
      'getReviews',
      'createReview'
    ]);
    reviewService.getSummaries.and.returnValue(of({}));
    reviewService.getReviews.and.returnValue(of([]));
    favoriteService = jasmine.createSpyObj<FavoriteService>('FavoriteService', [
      'getFavorites',
      'addFavorite',
      'removeFavorite'
    ]);
    favoriteService.getFavorites.and.returnValue(of([favorite]));
    favoriteService.addFavorite.and.returnValue(of(favorite));
    favoriteService.removeFavorite.and.returnValue(of({ success: true, menuItem: menuItem._id }));

    await TestBed.configureTestingModule({
      imports: [CustomerMenuComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ table: '5', phone: '9876543210' })) } },
        { provide: MenuService, useValue: menuService },
        { provide: ReviewService, useValue: reviewService },
        { provide: AnalyticsService, useValue: analyticsService },
        { provide: FavoriteService, useValue: favoriteService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerMenuComponent);
    component = fixture.componentInstance;
    cart = TestBed.inject(CartService);
    cart.clear();
    fixture.detectChanges();
  });

  it('shows popular dishes backed by orders and ignores unavailable dishes', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.popular-card').length).toBe(1);
    expect(element.textContent).toContain('Popular Dishes');
    expect(element.textContent).toContain('12 orders this month');
    expect(element.textContent).not.toContain('Removed dish');
  });

  it('adds a popular dish to the cart using its menu details', () => {
    const button = (fixture.nativeElement as HTMLElement).querySelector('.popular-add') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    expect(cart.totalCount()).toBe(1);
    expect(cart.getItems()[0].item.name).toBe('Butter Chicken');
    expect(component.popularMenuItem(popular.dishes[0])?.price).toBe(200);
  });

  it('shows saved favorites and marks favorite dishes with a pressed heart', () => {
    const element = fixture.nativeElement as HTMLElement;
    const heart = element.querySelector('.menu-card .favorite-toggle') as HTMLButtonElement;

    expect(element.querySelectorAll('.favorite-card').length).toBe(1);
    expect(element.textContent).toContain('Favorites');
    expect(element.textContent).toContain('Butter Chicken');
    expect(heart.getAttribute('aria-pressed')).toBe('true');
    expect(favoriteService.getFavorites).toHaveBeenCalledWith('9876543210');
  });

  it('removes a favorite through the service when the heart is tapped', () => {
    const heart = (fixture.nativeElement as HTMLElement).querySelector('.menu-card .favorite-toggle') as HTMLButtonElement;
    heart.click();
    fixture.detectChanges();

    expect(favoriteService.removeFavorite).toHaveBeenCalledWith('9876543210', menuItem._id);
    expect(component.isFavorite(menuItem._id)).toBe(false);
    expect(heart.getAttribute('aria-pressed')).toBe('false');
  });

  it('loads category chips from the search API', () => {
    const menuService = TestBed.inject(MenuService) as jasmine.SpyObj<MenuService>;
    expect(menuService.getCategories).toHaveBeenCalled();
    expect(component.categories).toEqual(['All', 'Mains']);
  });

  it('sends name, category and price filters to the menu search API', () => {
    const menuService = TestBed.inject(MenuService) as jasmine.SpyObj<MenuService>;
    menuService.getMenuItems.calls.reset();

    component.searchTerm = 'butter';
    component.selectedCategory = 'Mains';
    component.priceMin = 100;
    component.priceMax = 250;
    component.runSearch();

    expect(menuService.getMenuItems).toHaveBeenCalledWith({
      q: 'butter',
      category: 'Mains',
      minPrice: 100,
      maxPrice: 250,
      availableOnly: true
    });
  });

  it('rejects an inverted price range without calling the API', () => {
    const menuService = TestBed.inject(MenuService) as jasmine.SpyObj<MenuService>;
    menuService.getMenuItems.calls.reset();

    component.priceMin = 300;
    component.priceMax = 100;
    component.runSearch();

    expect(menuService.getMenuItems).not.toHaveBeenCalled();
    expect(component.filteredItems.length).toBe(0);
    expect(component.error).toContain('Minimum price');
  });

  it('ignores stale responses when search terms change quickly', () => {
    const menuService = TestBed.inject(MenuService) as jasmine.SpyObj<MenuService>;
    const staleResults = new Subject<MenuItem[]>();
    const latestResults = new Subject<MenuItem[]>();
    menuService.getMenuItems.and.returnValues(staleResults.asObservable(), latestResults.asObservable());

    component.searchTerm = 'dal';
    component.runSearch();
    component.searchTerm = 'butter';
    component.runSearch();

    const dal = { ...menuItem, _id: '333333333333333333333333', name: 'Dal Makhani' };
    staleResults.next([dal]);
    expect(component.filteredItems[0].name).toBe('Butter Chicken');

    latestResults.next([dal]);
    expect(component.filteredItems[0].name).toBe('Dal Makhani');
    expect(component.searching).toBe(false);
  });
});
