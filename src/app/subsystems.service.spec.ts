import { SubsystemsService } from './subsystems.service';
import { of, defer } from 'rxjs';
import { Subsystem } from './subsystem';
import { Method } from './method';
import { Service } from './service';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AppConfig } from './app.config';
import { AppConfigMock } from './app.config-mock';
import { InstanceVersion } from './instance-version';
import { MockInstance } from 'vitest';

describe('SubsystemsService', () => {
  let httpClientSpy: { get: MockInstance };
  let service: SubsystemsService;
  let config: AppConfigMock;

  beforeEach(() => {
    httpClientSpy = {
      get: vi.fn()
    };
    TestBed.configureTestingModule({
      providers: [
        SubsystemsService,
        { provide: AppConfigMock, useClass: AppConfigMock },
        { provide: AppConfig, useClass: AppConfigMock },
        { provide: HttpClient, useValue: httpClientSpy }
      ]
    });
    config = TestBed.inject(AppConfigMock);
    service = TestBed.inject(SubsystemsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should set instance on HTTP OK', async () => {
    const sourceSubsystems = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        memberCode: 'MEMBER',
        methods: [
          {
            methodStatus: 'OK',
            serviceCode: 'SERVICE',
            wsdl: 'URL',
            serviceVersion: 'VER'
          }
        ]
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        memberCode: 'MEMBER2',
        methods: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'OK',
        memberCode: 'MEMBER3',
        methods: [],
        services: [
          {
            status: 'OK',
            serviceCode: 'SERVICE',
            openapi: 'URL'
          }
        ]
      }
    ];
    const expectedSubsystems = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER',
        fullSubsystemName: 'INST/CLASS/MEMBER/SYSTEM',
        methods: [
          {
            methodStatus: 'OK',
            serviceCode: 'SERVICE',
            wsdl: 'URL',
            serviceVersion: 'VER',
            fullMethodName: 'INST/CLASS/MEMBER/SYSTEM/SERVICE/VER'
          }
        ],
        services: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER2',
        fullSubsystemName: 'INST/CLASS/MEMBER2/SYSTEM',
        methods: [],
        services: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'OK',
        memberCode: 'MEMBER3',
        fullSubsystemName: 'INST/CLASS/MEMBER3/SYSTEM',
        methods: [],
        services: [
          {
            status: 'OK',
            serviceCode: 'SERVICE',
            openapi: 'URL',
            fullServiceName: 'INST/CLASS/MEMBER3/SYSTEM/SERVICE'
          }
        ]
      }
    ];
    httpClientSpy.get.mockReturnValue(of(sourceSubsystems));
    // Setting value to test resetting of values
    service.subsystemsSubject.next([new Subsystem()]);
    service.filteredSubsystemsSubject.next([new Subsystem()]);
    // Disabling updateInstanceVersions()
    service.updateInstanceVersions = () => {/* do nothing */};

    service.setInstance('EE', '');
    // Waiting for asynchronous work
    await Promise.resolve();
    expect(httpClientSpy.get).toHaveBeenCalledWith('https://www.x-tee.ee/catalogue/EE/wsdls/index.json');
    expect(service.subsystemsSubject.value).toEqual(expectedSubsystems);
    // No filters yet
    expect(service.filteredSubsystemsSubject.value).toEqual(expectedSubsystems);

    service.setInstance('EE', '20190415080141');
    // Waiting for asynchronous work
    await Promise.resolve();
    expect(httpClientSpy.get).toHaveBeenCalledWith('https://www.x-tee.ee/catalogue/EE/wsdls/index_20190415080141.json');
  });

  it('should not request instance version that is not a catalogue version', () => {
    const invalidVersions = [
      '/../EE/GOV/MEMBER/SYSTEM/0.wsdl?',
      '/../../../api/catalogue/v1/file/1#',
      '12345',
      '20190415080141.json?',
      '20190415080141\n'
    ];
    const warnings: string[] = [];
    service.warnings.subscribe(warning => { warnings.push(warning); });
    // Disabling updateInstanceVersions()
    service.updateInstanceVersions = () => {/* do nothing */};

    for (const version of invalidVersions) {
      // Setting value to test resetting of values
      service.subsystemsSubject.next([new Subsystem()]);
      service.filteredSubsystemsSubject.next([new Subsystem()]);

      service.setInstance('EE', version);
      expect(service.subsystemsSubject.value).toEqual([]);
      expect(service.filteredSubsystemsSubject.value).toEqual([]);
    }
    expect(httpClientSpy.get).not.toHaveBeenCalled();
    expect(warnings).toEqual(invalidVersions.map(() => 'service.dataLoadingError'));
  });

  it('should set instance on HTTP ERROR', async () => {
    const errorResponse = new HttpErrorResponse({error: 'error', status: 404, statusText: 'Not Found'});
    httpClientSpy.get.mockReturnValue(defer(() => Promise.reject(errorResponse)));
    // Setting value to test resetting of values
    service.subsystemsSubject.next([new Subsystem()]);
    service.filteredSubsystemsSubject.next([new Subsystem()]);
    // Disabling updateInstanceVersions()
    service.updateInstanceVersions = () => {/* do nothing */};

    service.setInstance('EE', '');
    // Waiting for asynchronous work
    await Promise.resolve();
    expect(httpClientSpy.get).toHaveBeenCalledWith('https://www.x-tee.ee/catalogue/EE/wsdls/index.json');
    expect(service.subsystemsSubject.value).toEqual([]);
    expect(service.filteredSubsystemsSubject.value).toEqual([]);
  });

  it('should set instance versions on HTTP OK', async () => {
    const sourceHistory = [
      {
        reportTime: '2019-04-15 08:01:41',
        reportPath: 'index_20190415080141.json'
      },
      {
        reportTime: '2019-04-14 08:01:37',
        reportPath: 'index_FAIL.json'
      }
    ];
    const expectedInstanceVersions = [
      {
        reportTime: '2019-04-15 08:01:41',
        reportTimeCompact: '20190415080141',
        reportPath: 'index_20190415080141.json'
      }
    ];
    httpClientSpy.get.mockReturnValue(of(sourceHistory));
    // Setting value to test resetting of values
    service.instanceVersionsSubject.next([new InstanceVersion()]);
    // Disabling updateSubsystems()
    service.updateSubsystems = () => {/* do nothing */};

    service.setInstance('EE', '');
    // Waiting for asynchronous work
    await Promise.resolve();
    expect(httpClientSpy.get).toHaveBeenCalledWith('https://www.x-tee.ee/catalogue/EE/wsdls/history.json');
    expect(service.instanceVersionsSubject.value).toEqual(expectedInstanceVersions);

    const longHistory = [];
    for (let i = 0; i < config.getConfig('HISTORY_LIMIT') + 1; i++) {
      longHistory.push(
        {
          reportTime: '2019-04-15 08:01:41',
          reportPath: 'index_20190415080141.json'
        }
      );
    }
    httpClientSpy.get.mockReturnValue(of(longHistory));
    service.setInstance('EE');
    // Waiting for asynchronous work
    await Promise.resolve();
    expect(longHistory).toHaveLength(config.getConfig('HISTORY_LIMIT') + 1);
    expect(service.instanceVersionsSubject.value).toHaveLength(config.getConfig('HISTORY_LIMIT'));

  });

  it('should set instance versions on HTTP ERROR', async () => {
    const errorResponse = new HttpErrorResponse({error: 'error', status: 404, statusText: 'Not Found'});
    httpClientSpy.get.mockReturnValue(defer(() => Promise.reject(errorResponse)));
    // Setting value to test resetting of values
    service.instanceVersionsSubject.next([new InstanceVersion()]);
    // Disabling updateSubsystems()
    service.updateSubsystems = () => {/* do nothing */};

    service.setInstance('EE');
    // Waiting for asynchronous work
    await Promise.resolve();
    expect(httpClientSpy.get).toHaveBeenCalledWith('https://www.x-tee.ee/catalogue/EE/wsdls/history.json');
    expect(service.instanceVersionsSubject.value).toEqual([]);
  });

  it('should filter nonEmpty subsystems', () => {
    const sourceSubsystems = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER',
        fullSubsystemName: 'INST/CLASS/MEMBER/SYSTEM',
        methods: [{} as Method],
        services: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER2',
        fullSubsystemName: 'INST/CLASS/MEMBER2/SYSTEM',
        methods: [],
        services: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'OK',
        memberCode: 'MEMBER3',
        fullSubsystemName: 'INST/CLASS/MEMBER3/SYSTEM',
        methods: [],
        services: [{} as Service]
      },
    ];
    const expectedSubsystems = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER',
        fullSubsystemName: 'INST/CLASS/MEMBER/SYSTEM',
        methods: [{} as Method],
        services: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'OK',
        memberCode: 'MEMBER3',
        fullSubsystemName: 'INST/CLASS/MEMBER3/SYSTEM',
        methods: [],
        services: [{} as Service]
      }
    ];
    service.subsystemsSubject.next(sourceSubsystems as Subsystem[]);
    service.setNonEmpty(true);
    expect(service.filteredSubsystemsSubject.value).toEqual(expectedSubsystems);
  });

  it('should set filter for subsystems', async () => {
    const sourceSubsystems = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER',
        fullSubsystemName: 'INST/CLASS/MEMBER/SYSTEM',
        methods: [
          {
            methodStatus: 'OK',
            serviceCode: 'SERVICE',
            wsdl: 'URL',
            serviceVersion: 'VER',
            fullMethodName: 'INST/CLASS/MEMBER/SYSTEM/SERVICE/VER'
          },
          {
            methodStatus: 'OK',
            serviceCode: 'SERVICE2',
            wsdl: 'URL',
            serviceVersion: 'VER',
            fullMethodName: 'INST/CLASS/MEMBER/SYSTEM/SERVICE2/VER'
          }
        ],
        services: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER2',
        fullSubsystemName: 'INST/CLASS/MEMBER2/SYSTEM',
        methods: [],
        services: []
      },
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'OK',
        memberCode: 'MEMBER3',
        fullSubsystemName: 'INST/CLASS/MEMBER3/SYSTEM',
        methods: [],
        services: [
          {
            status: 'OK',
            serviceCode: 'SERVICE',
            openapi: 'URL',
            fullServiceName: 'INST/CLASS/MEMBER3/SYSTEM/RESTSRV'
          },
          {
            status: 'OK',
            serviceCode: 'SERVICE2',
            openapi: 'URL',
            fullServiceName: 'INST/CLASS/MEMBER3/SYSTEM/RESTSRV2'
          }
        ]
      }
    ];
    const expectedSubsystems1 = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER2',
        fullSubsystemName: 'INST/CLASS/MEMBER2/SYSTEM',
        methods: [],
        services: []
      }
    ];
    const expectedSubsystems2 = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER',
        fullSubsystemName: 'INST/CLASS/MEMBER/SYSTEM',
        methods: [
          {
            methodStatus: 'OK',
            serviceCode: 'SERVICE2',
            wsdl: 'URL',
            serviceVersion: 'VER',
            fullMethodName: 'INST/CLASS/MEMBER/SYSTEM/SERVICE2/VER'
          }
        ],
        services: []
      }
    ];
    const expectedSubsystems3 = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'OK',
        memberCode: 'MEMBER3',
        fullSubsystemName: 'INST/CLASS/MEMBER3/SYSTEM',
        methods: [],
        services: [
          {
            status: 'OK',
            serviceCode: 'SERVICE2',
            openapi: 'URL',
            fullServiceName: 'INST/CLASS/MEMBER3/SYSTEM/RESTSRV2'
          }
        ]
      }
    ];
    service.subsystemsSubject.next(sourceSubsystems as Subsystem[]);

    // Filter starts changing after FILTER_DEBOUNCE time. Adding some extra time to make sure that process had finished.
    const filterUpdateTime = config.getConfig('FILTER_DEBOUNCE') + 50;

    // Search member without methods
    service.setFilter('MEMBER2');
    // Waiting for a debounce time to apply filter
    await new Promise(resolve => setTimeout(resolve, filterUpdateTime));
    expect(service.filteredSubsystemsSubject.value).toEqual(expectedSubsystems1);

    // Search member with multiple methods
    service.setFilter('SERVICE2');
    // Waiting for a debounce time to apply filter
    await new Promise(resolve => setTimeout(resolve, filterUpdateTime));
    expect(service.filteredSubsystemsSubject.value).toEqual(expectedSubsystems2);

    // Search member with multiple services
    service.setFilter('RESTSRV2');
    // Waiting for a debounce time to apply filter
    await new Promise(resolve => setTimeout(resolve, filterUpdateTime));
    expect(service.filteredSubsystemsSubject.value).toEqual(expectedSubsystems3);

    // Search with limit
    const sourceSubsystems2 = [];
    for (let i = 0; i < config.getConfig('DEFAULT_LIMIT') + 1; i++) {
      sourceSubsystems2.push(
        {
          memberClass: 'CLASS',
          subsystemCode: 'SYSTEM',
          xRoadInstance: 'INST',
          subsystemStatus: 'OK',
          servicesStatus: 'OK',
          memberCode: 'MEMBER' + i,
          fullSubsystemName: 'INST/CLASS/MEMBER' + i + '/SYSTEM',
          methods: [],
          services: []
        }
      );
    }
    service.subsystemsSubject.next(sourceSubsystems2 as Subsystem[]);
    service.setFilter('MEMBER');
    // Waiting for a debounce time to apply filter
    await new Promise(resolve => setTimeout(resolve, filterUpdateTime));
    expect(service.filteredSubsystemsSubject.value).toHaveLength(config.getConfig('DEFAULT_LIMIT'));
  });

  it('should set limit', () => {
    const sourceSubsystems = [];
    for (let i = 0; i < 51; i++) {
      sourceSubsystems.push(
        {
          memberClass: 'CLASS',
          subsystemCode: 'SYSTEM',
          xRoadInstance: 'INST',
          subsystemStatus: 'OK',
          memberCode: 'MEMBER' + i,
          fullSubsystemName: 'INST/CLASS/MEMBER' + i + '/SYSTEM',
          methods: []
        }
      );
    }
    service.subsystemsSubject.next(sourceSubsystems as unknown as Subsystem[]);

    service.setLimit('all');
    expect(service.filteredSubsystemsSubject.value).toHaveLength(51);

    service.setLimit('50');
    expect(service.filteredSubsystemsSubject.value).toHaveLength(50);

    service.setLimit('20');
    expect(service.filteredSubsystemsSubject.value).toHaveLength(20);

    service.setLimit('10');
    expect(service.filteredSubsystemsSubject.value).toHaveLength(10);

    // Should set default limit of 10
    service.setLimit('5');
    expect(service.filteredSubsystemsSubject.value).toHaveLength(10);
  });

  it('getLimit should work', () => {
    expect(service.getLimit()).toEqual(config.getConfig('DEFAULT_LIMIT').toString());

    service.setLimit('all');
    expect(service.getLimit()).toEqual('all');
  });

  it('getLimits should work', () => {
    expect(service.getLimits()).toEqual(config.getConfig('LIMITS'));
  });

  it('getInstances should work', () => {
    expect(service.getInstances()).toEqual(Object.keys(config.getConfig('INSTANCES')));
  });

  it('getDefaultInstance should work', () => {
    expect(service.getDefaultInstance()).toEqual(Object.keys(config.getConfig('INSTANCES'))[0]);
  });

  it('getInstance should work', () => {
    // Default value
    expect(service.getInstance()).toEqual('');
  });

  it('getApiUrlBase should work', () => {
    // Default value
    expect(service.getApiUrlBase()).toEqual('');
  });

  it('should not reset subsystems when there are no values', async () => {
    const nextSpy = vi.spyOn(service.subsystemsSubject, 'next');
    httpClientSpy.get.mockReturnValue(of([]));
    // Disabling updateInstanceVersions()
    service.updateInstanceVersions = () => {/* do nothing */};

    // subsystemsSubject is empty, so no reset should happen
    service.setInstance('EE', '');
    // Waiting for asynchronous work
    await Promise.resolve();
    // Only the result of the request, no reset before it
    expect(nextSpy).toHaveBeenCalledTimes(1);
    expect(service.subsystemsSubject.value).toEqual([]);
  });

  it('should not update filter when it does not change', async () => {
    const sourceSubsystems = [
      {
        memberClass: 'CLASS',
        subsystemCode: 'SYSTEM',
        xRoadInstance: 'INST',
        subsystemStatus: 'OK',
        servicesStatus: 'ERROR',
        memberCode: 'MEMBER',
        fullSubsystemName: 'INST/CLASS/MEMBER/SYSTEM',
        methods: [],
        services: []
      }
    ];
    service.subsystemsSubject.next(sourceSubsystems as Subsystem[]);

    // Filter starts changing after FILTER_DEBOUNCE time. Adding some extra time to make sure that process had finished.
    const filterUpdateTime = config.getConfig('FILTER_DEBOUNCE') + 50;

    service.setFilter('MEMBER');
    // Waiting for a debounce time to apply filter
    await new Promise(resolve => setTimeout(resolve, filterUpdateTime));
    expect(service.getfilter()).toEqual('MEMBER');

    // Spying on the debounced subject, because distinctUntilChanged() hides
    // a repeated value from filteredSubsystemsSubject anyway
    const updateFilterSpy = vi.spyOn(service['updateFilter'], 'next');
    const filteredSpy = vi.spyOn(service.filteredSubsystemsSubject, 'next');
    // Same filter (trimmed) should not trigger an update
    service.setFilter('  MEMBER  ');
    await new Promise(resolve => setTimeout(resolve, filterUpdateTime));
    expect(updateFilterSpy).not.toHaveBeenCalled();
    expect(filteredSpy).not.toHaveBeenCalled();
    expect(service.getfilter()).toEqual('MEMBER');
  });
});
