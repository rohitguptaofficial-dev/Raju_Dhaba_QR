import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MenuService } from './menu.service';

describe('MenuService', () => {
  let service: MenuService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(MenuService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('sends smart search query params to the menu API', () => {
    service.getMenuItems({
      q: 'butter',
      category: 'Mains',
      minPrice: 100,
      maxPrice: 250,
      availableOnly: true
    }).subscribe();

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/menu') && req.method === 'GET');
    expect(request.request.params.get('q')).toBe('butter');
    expect(request.request.params.get('category')).toBe('Mains');
    expect(request.request.params.get('minPrice')).toBe('100');
    expect(request.request.params.get('maxPrice')).toBe('250');
    expect(request.request.params.get('availableOnly')).toBe('true');
    request.flush([]);
  });

  it('omits the All category sentinel from menu requests', () => {
    service.getMenuItems({ category: 'All' }).subscribe();

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/menu'));
    expect(request.request.params.has('category')).toBe(false);
    request.flush([]);
  });

  it('fetches categories from the menu API', () => {
    let categories: string[] = [];
    service.getCategories().subscribe((value) => (categories = value));

    const request = httpMock.expectOne((req) => req.url.endsWith('/api/menu/categories'));
    expect(request.request.method).toBe('GET');
    request.flush(['Breads', 'Mains']);
    expect(categories).toEqual(['Breads', 'Mains']);
  });
});
