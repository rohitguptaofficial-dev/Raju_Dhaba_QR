import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AdminMenuComponent } from './admin-menu.component';
import { MenuService } from '../../services/menu.service';
import { MenuItem } from '../../models/menu-item.model';

describe('AdminMenuComponent search', () => {
  let component: AdminMenuComponent;
  let fixture: ComponentFixture<AdminMenuComponent>;
  let menuService: jasmine.SpyObj<MenuService>;

  const item: MenuItem = {
    _id: '507f1f77bcf86cd799439011',
    name: 'Butter Chicken',
    category: 'Mains',
    description: 'Creamy tomato gravy',
    price: 220,
    image: '/butter.png',
    available: true
  };

  beforeEach(async () => {
    menuService = jasmine.createSpyObj<MenuService>('MenuService', [
      'getMenuItems',
      'getCategories',
      'addMenuItem',
      'updateMenuItem',
      'deleteMenuItem'
    ]);
    menuService.getMenuItems.and.callFake((query?: Parameters<MenuService['getMenuItems']>[0]) =>
      of(query ? [item] : [item])
    );
    menuService.getCategories.and.returnValue(of(['Mains']));

    await TestBed.configureTestingModule({
      imports: [AdminMenuComponent],
      providers: [{ provide: MenuService, useValue: menuService }]
    })
      .overrideComponent(AdminMenuComponent, { set: { template: '', styles: [] } })
      .compileComponents();

    fixture = TestBed.createComponent(AdminMenuComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads categories from the search API', () => {
    expect(menuService.getCategories).toHaveBeenCalled();
    expect(component.categories).toEqual(['Mains']);
  });

  it('sends name, category and price filters to the menu API', () => {
    menuService.getMenuItems.calls.reset();
    component.searchTerm = 'butter';
    component.categoryFilter = 'Mains';
    component.priceMin = 100;
    component.priceMax = 250;

    component.runSearch();

    expect(menuService.getMenuItems).toHaveBeenCalledWith({
      q: 'butter',
      category: 'Mains',
      minPrice: 100,
      maxPrice: 250
    });
    expect(component.filteredItems).toEqual([item]);
  });

  it('rejects an inverted price range without querying the API', () => {
    menuService.getMenuItems.calls.reset();
    component.priceMin = 300;
    component.priceMax = 100;

    component.runSearch();

    expect(menuService.getMenuItems).not.toHaveBeenCalled();
    expect(component.filterError).toContain('Minimum price');
  });

  it('clears all filters and restores the full menu', () => {
    component.searchTerm = 'butter';
    component.categoryFilter = 'Mains';
    component.priceMin = 100;
    component.clearFilters();

    expect(component.searchTerm).toBe('');
    expect(component.categoryFilter).toBe('All');
    expect(component.priceMin).toBeNull();
    expect(component.filteredItems).toEqual([item]);
  });
});
