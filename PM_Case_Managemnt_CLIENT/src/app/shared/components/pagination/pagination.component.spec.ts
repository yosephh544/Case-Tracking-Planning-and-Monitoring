import { TestBed } from '@angular/core/testing';
import { IconComponent } from '../icon/icon.component';
import { PaginationComponent } from './pagination.component';

describe('PaginationComponent', () => {
  function create(page: number, pageSize: number, totalCount: number) {
    TestBed.configureTestingModule({ declarations: [PaginationComponent, IconComponent] });
    const fixture = TestBed.createComponent(PaginationComponent);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('pageSize', pageSize);
    fixture.componentRef.setInput('totalCount', totalCount);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the range and a window of five pages around the current one', () => {
    const c = create(7, 10, 95).componentInstance;
    expect(c.totalPages()).toBe(10);
    expect([c.from(), c.to()]).toEqual([61, 70]);
    expect(c.pages()).toEqual([5, 6, 7, 8, 9]);
  });

  it('clamps the window at the ends and handles empty results', () => {
    expect(create(10, 10, 95).componentInstance.pages()).toEqual([6, 7, 8, 9, 10]);
    TestBed.resetTestingModule();
    const empty = create(1, 10, 0).componentInstance;
    expect([empty.from(), empty.to(), empty.pages()]).toEqual([0, 0, [1]]);
  });

  it('emits only valid page changes', () => {
    const c = create(1, 10, 25).componentInstance;
    const emitted: number[] = [];
    c.pageChange.subscribe((p) => emitted.push(p));
    c.go(0);
    c.go(1);
    c.go(4);
    c.go(2);
    expect(emitted).toEqual([2]);
  });
});
